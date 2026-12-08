import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { authMiddleware } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { World } from '../models/World';
import { MapNode, visibleMapNodeFilter } from '../models/MapNode';
import { Playthrough } from '../models/Playthrough';
import { createUserProviderRegistry } from '../providers/registry';
import { UserSettings } from '../models/UserSettings';

const router = Router();

function getUserId(req: AuthRequest, res: Response): string | null {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ status: 'error', message: 'Authentication required' });
    return null;
  }
  return userId;
}

function notFound(res: Response, message = 'Resource not found'): void {
  res.status(404).json({ status: 'error', message });
}

function getParam(req: AuthRequest, res: Response, name: string): string | null {
  const value = req.params[name];
  if (typeof value !== 'string') {
    res.status(400).json({ status: 'error', message: `${name} is required` });
    return null;
  }
  return value;
}

/** True when the world has at least one playthrough — editing world/map is then locked. */
async function worldHasPlaythrough(worldId: string): Promise<boolean> {
  const count = await Playthrough.countDocuments({ worldId });
  return count > 0;
}

const WORLD_LOCKED_MESSAGE = 'World cannot be edited while it has playthroughs.';

const generateMapSchema = z.object({
  modelProvider: z.enum(['writer', 'context', 'support']).default('writer'),
  prompt: z.string().optional(),
});

// Multiverse world: produce a DRAFT (nested nodes) for the customiser — nothing is persisted.
router.post('/:worldId/generate', authMiddleware, validate(generateMapSchema), async (req: AuthRequest, res: Response) => {
  const worldId = getParam(req, res, 'worldId');
  if (!worldId) return;

  const { modelProvider, prompt } = req.body as z.infer<typeof generateMapSchema>;
  const userId = getUserId(req, res);
  if (!userId) return;

  const world = await World.findOne({ _id: worldId, userId }).lean();
  if (!world) {
    res.status(404).json({ status: 'error', message: 'World not found' });
    return;
  }

  if (await worldHasPlaythrough(worldId)) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }

  const settings = await UserSettings.findOne({ userId }).lean();
  if (!settings?.aiSettings) {
    res.status(400).json({ status: 'error', message: 'AI settings not configured' });
    return;
  }

  const registry = createUserProviderRegistry(settings.aiSettings);
  const handle = modelProvider === 'context'
    ? registry.getContextModel()
    : modelProvider === 'support'
      ? registry.getSupportModel()
      : registry.getWriterModel();

  const { generateMapDraft } = await import('../agents/mapDraftAgent');
  const draft = await generateMapDraft({
    worldDescription: world.description,
    genre: world.genre,
    scale: world.mapScale,
    model: handle.model,
    providerOptions: handle.providerOptions,
    language: settings.language,
    hint: prompt,
  });
  res.json({ status: 'success', data: draft });
});

// ── Multiverse map (MapNode tree) ──────────────────────────────────────

router.get('/:worldId/tree', authMiddleware, async (req: AuthRequest, res: Response) => {
  const worldId = getParam(req, res, 'worldId');
  if (!worldId) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const world = await World.findOne({ _id: worldId, userId }).select('mapScale').lean();
  if (!world) {
    notFound(res, 'World not found');
    return;
  }

  // Default: world-level nodes only (the map customiser edits the world map,
  // never a playthrough's own geography). In-playthrough screens pass
  // ?playthroughId=<id> to also receive that playthrough's nodes.
  const playthroughParam = req.query.playthroughId;
  const playthroughId = typeof playthroughParam === 'string' && playthroughParam ? playthroughParam : null;
  if (playthroughId) {
    const playthrough = await Playthrough.findOne({ _id: playthroughId, worldId }).select('_id').lean();
    if (!playthrough) {
      notFound(res, 'Playthrough not found');
      return;
    }
  }

  const nodes = await MapNode.find(visibleMapNodeFilter(worldId, playthroughId)).sort({ level: 1 }).lean();
  // `locked`: the world already has a playthrough, so world-level map edits
  // are rejected (409) — the customiser uses this to switch to read-only.
  const locked = await worldHasPlaythrough(worldId);
  res.json({ status: 'success', data: { scale: world.mapScale, nodes, locked } });
});

const nodeAreaUnitSchema = z.string().min(1);
const nodeCenterSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const nodeUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  area: z.number().min(0).optional(),
  areaUnit: nodeAreaUnitSchema.optional(),
  pos: nodeCenterSchema.optional(),
  neighbors: z.array(z.string()).optional(),
  connectedNodeIds: z.array(z.string()).optional(),
  portalEdgeIds: z.array(z.string()).optional(),
  status: z.enum(['undiscovered', 'known', 'visited', 'cleared', 'traveling']).optional(),
  mandatory: z.record(z.string(), z.unknown()).optional(),
  dynamicStats: z
    .array(z.object({ k: z.string(), v: z.union([z.string(), z.number(), z.boolean()]), t: z.string(), maxV: z.number().optional() }))
    .optional(),
});

router.patch('/node/:nodeId', authMiddleware, validate(nodeUpdateSchema), async (req: AuthRequest, res: Response) => {
  const nodeId = getParam(req, res, 'nodeId');
  if (!nodeId) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const node = await MapNode.findById(nodeId).lean();
  if (!node) {
    notFound(res, 'Node not found');
    return;
  }
  const world = await World.findOne({ _id: node.worldId, userId }).select('_id').lean();
  if (!world) {
    notFound(res, 'Node not found');
    return;
  }
  if (await worldHasPlaythrough(node.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }

  // Unbounded tiers (multiverse/world) never carry an area; stat keys are
  // normalised to readable labels before persisting.
  const patchBody: Record<string, unknown> = { ...(req.body as Record<string, unknown>) };
  if (node.tierType === 'multiverse' || node.tierType === 'world') {
    delete patchBody.area;
    delete patchBody.areaUnit;
  }
  if (Array.isArray(patchBody.dynamicStats)) {
    const { normalizeDynamicStats } = await import('../agents/mapAgent');
    patchBody.dynamicStats = normalizeDynamicStats(
      patchBody.dynamicStats as Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>,
    );
  }

  const updated = await MapNode.findByIdAndUpdate(nodeId, { $set: patchBody }, { returnDocument: 'after' }).lean();
  res.json({ status: 'success', data: { node: updated } });
});

router.delete('/node/:nodeId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const nodeId = getParam(req, res, 'nodeId');
  if (!nodeId) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const node = await MapNode.findById(nodeId).lean();
  if (!node) {
    notFound(res, 'Node not found');
    return;
  }
  const world = await World.findOne({ _id: node.worldId, userId }).select('_id').lean();
  if (!world) {
    notFound(res, 'Node not found');
    return;
  }
  if (await worldHasPlaythrough(node.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }

  // Cascade: delete descendants, then detach from parent/neighbours.
  const toDelete: string[] = [nodeId];
  const queue = [nodeId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const children = await MapNode.find({ parentId: cur }).select('_id').lean();
    for (const c of children) {
      toDelete.push(c._id.toString());
      queue.push(c._id.toString());
    }
  }
  await MapNode.deleteMany({ _id: { $in: toDelete } });
  if (node.parentId) {
    await MapNode.findByIdAndUpdate(node.parentId, { $pull: { connectedNodeIds: nodeId } });
  }
  await MapNode.updateMany({ neighbors: nodeId }, { $pull: { neighbors: nodeId } });
  await MapNode.updateMany({ connectedNodeIds: nodeId }, { $pull: { connectedNodeIds: nodeId } });
  await MapNode.updateMany({ portalEdgeIds: nodeId }, { $pull: { portalEdgeIds: nodeId } });
  res.json({ status: 'success', data: { deleted: true, count: toDelete.length } });
});

const nodeCreateSchema = z.object({
  parentId: z.string().nullable().optional(),
  tierType: z.enum(['multiverse', 'world', 'planet', 'super-continent', 'region', 'location']),
  name: z.string().min(1),
  description: z.string().optional(),
  area: z.number().min(0).optional(),
  areaUnit: nodeAreaUnitSchema.optional(),
  pos: nodeCenterSchema.optional(),
  neighbors: z.array(z.string()).optional(),
  connectedNodeIds: z.array(z.string()).optional(),
  portalEdgeIds: z.array(z.string()).optional(),
  mandatory: z.record(z.string(), z.unknown()).optional(),
  dynamicStats: z
    .array(z.object({ k: z.string(), v: z.union([z.string(), z.number(), z.boolean()]), t: z.string(), maxV: z.number().optional() }))
    .optional(),
});

router.post('/:worldId/nodes', authMiddleware, validate(nodeCreateSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
  const worldId = getParam(req, res, 'worldId');
  if (!worldId) return;
  const userId = getUserId(req, res);
  if (!userId) return;

  const world = await World.findOne({ _id: worldId, userId }).select('mapScale').lean();
  if (!world) {
    notFound(res, 'World not found');
    return;
  }

  if (await worldHasPlaythrough(worldId)) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }

  const { upsertMapNodes } = await import('../agents/mapAgent');
  const body = req.body as z.infer<typeof nodeCreateSchema>;
  const result = await upsertMapNodes({
    worldId,
    nodes: [
      {
        parentId: body.parentId ?? null,
        tierType: body.tierType,
        name: body.name,
        description: body.description,
        area: body.area,
        areaUnit: body.areaUnit,
        pos: body.pos,
        neighborIds: body.neighbors,
        connectedNodeIds: body.connectedNodeIds,
        portalEdgeIds: body.portalEdgeIds,
        mandatory: body.mandatory,
        dynamicStats: body.dynamicStats,
      },
    ],
  });
  res.status(201).json({ status: 'success', data: result });
  } catch (err) {
    next(err);
  }
});

export default router;