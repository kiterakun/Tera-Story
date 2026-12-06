import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { authMiddleware } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { Continent } from '../models/Continent';
import { Region } from '../models/Region';
import { Location } from '../models/Location';
import { World } from '../models/World';
import { MapNode } from '../models/MapNode';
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

async function userOwnsWorld(worldId: mongoose.Types.ObjectId | string, userId: string): Promise<boolean> {
  const world = await World.exists({ _id: worldId, userId });
  return Boolean(world);
}

async function userOwnsContinent(continentId: mongoose.Types.ObjectId | string, userId: string): Promise<boolean> {
  const continent = await Continent.findById(continentId).select('worldId').lean();
  return Boolean(continent && await userOwnsWorld(continent.worldId, userId));
}

async function userOwnsRegion(regionId: mongoose.Types.ObjectId | string, userId: string): Promise<boolean> {
  const region = await Region.findById(regionId).select('continentId').lean();
  return Boolean(region && await userOwnsContinent(region.continentId, userId));
}

async function userOwnsPlaythrough(playthroughId: mongoose.Types.ObjectId | string, userId: string): Promise<boolean> {
  const playthrough = await Playthrough.exists({ _id: playthroughId, userId });
  return Boolean(playthrough);
}

async function userCanAccessLocation(locationId: mongoose.Types.ObjectId | string, userId: string): Promise<boolean> {
  const location = await Location.findById(locationId).select('regionId playthroughId').lean();
  if (!location) return false;
  if (location.playthroughId) {
    return userOwnsPlaythrough(location.playthroughId, userId);
  }
  return userOwnsRegion(location.regionId, userId);
}

/** True when the world has at least one playthrough — editing world/map is then locked. */
async function worldHasPlaythrough(worldId: string): Promise<boolean> {
  const count = await Playthrough.countDocuments({ worldId });
  return count > 0;
}

const WORLD_LOCKED_MESSAGE = 'World cannot be edited while it has playthroughs.';

router.get('/:worldId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const worldId = getParam(req, res, 'worldId');
  if (!worldId) return;

  const world = await World.findOne({ _id: worldId, userId }).select('_id totalArea areaUnit').lean();
  if (!world) {
    notFound(res, 'World not found');
    return;
  }

  const continents = await Continent.find({ worldId: world._id }).lean();
  const continentsWithRegions = await Promise.all(
    continents.map(async (continent) => {
      const regions = await Region.find({ continentId: continent._id }).lean();
      return { ...continent, regions };
    })
  );

  res.json({ status: 'success', data: { continents: continentsWithRegions, totalArea: world.totalArea ?? null, areaUnit: world.areaUnit ?? null } });
});

router.get('/continent/:continentId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const continentId = getParam(req, res, 'continentId');
  if (!continentId) return;

  const continent = await Continent.findById(continentId).lean();
  if (!continent || !await userOwnsWorld(continent.worldId, userId)) {
    notFound(res, 'Continent not found');
    return;
  }
  const regions = await Region.find({ continentId }).lean();

  res.json({ status: 'success', data: { continent, regions } });
});

router.get('/region/:regionId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const regionId = getParam(req, res, 'regionId');
  if (!regionId) return;
  const { playthroughId } = req.query;

  const region = await Region.findById(regionId).lean();
  if (!region || !await userOwnsContinent(region.continentId, userId)) {
    notFound(res, 'Region not found');
    return;
  }
  if (typeof playthroughId === 'string' && playthroughId !== 'current' && !await userOwnsPlaythrough(playthroughId, userId)) {
    notFound(res, 'Playthrough not found');
    return;
  }
  const query = {
    regionId,
    $or: playthroughId && playthroughId !== 'current'
      ? [
          { playthroughId: { $exists: false } },
          { playthroughId: null },
          { playthroughId }
        ]
      : [
          { playthroughId: { $exists: false } },
          { playthroughId: null }
        ]
  };

  const locations = await Location.find(query).lean();

  res.json({ status: 'success', data: { region, locations } });
});

router.get('/travel-options/:locationId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const locationId = getParam(req, res, 'locationId');
  if (!locationId) return;
  const { playthroughId } = req.query;

  const currentLocation = await Location.findById(locationId).lean();
  if (!currentLocation || !await userCanAccessLocation(locationId, userId)) {
    notFound(res, 'Location not found');
    return;
  }
  if (typeof playthroughId === 'string' && playthroughId !== 'current' && !await userOwnsPlaythrough(playthroughId, userId)) {
    notFound(res, 'Playthrough not found');
    return;
  }
  const connectedLocations = currentLocation.connectedLocations ?? [];
  const query = {
    _id: { $in: connectedLocations },
    $or: playthroughId && playthroughId !== 'current'
      ? [
          { playthroughId: { $exists: false } },
          { playthroughId: null },
          { playthroughId }
        ]
      : [
          { playthroughId: { $exists: false } },
          { playthroughId: null }
        ]
  };

  const destinations = await Location.find(query).lean();

  res.json({ status: 'success', data: { currentLocation, destinations } });
});

// ── Playthrough-specific endpoints ─────────────────────────────────────

router.get('/playthrough/:playthroughId/locations', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const playthroughId = getParam(req, res, 'playthroughId');
  if (!playthroughId) return;

  const playthrough = await Playthrough.findOne({ _id: playthroughId, userId }).select('_id').lean();
  if (!playthrough) {
    notFound(res, 'Playthrough not found');
    return;
  }

  const locations = await Location.find({ playthroughId }).lean();

  // Group by region for structured display
  const regionIds = [...new Set(locations.map(l => l.regionId.toString()))];
  const regions = await Region.find({ _id: { $in: regionIds } }).lean();
  const regionMap = new Map(regions.map(r => [r._id.toString(), r]));

  const locationsWithRegions = locations.map(loc => ({
    ...loc,
    region: regionMap.get(loc.regionId.toString()) || null,
  }));

  res.json({ status: 'success', data: { locations: locationsWithRegions } });
});

router.get('/playthrough/:playthroughId/current', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const playthroughId = getParam(req, res, 'playthroughId');
  if (!playthroughId) return;

  const playthrough = await Playthrough.findOne({ _id: playthroughId, userId }).lean();
  if (!playthrough) {
    res.status(404).json({ status: 'error', message: 'Playthrough not found' });
    return;
  }

  if (!playthrough.currentLocationId) {
    res.json({ status: 'success', data: { currentLocation: null, region: null, continent: null, connectedLocations: [] } });
    return;
  }

  const currentLocation = await Location.findById(playthrough.currentLocationId).lean();
  if (!currentLocation) {
    res.json({ status: 'success', data: { currentLocation: null, region: null, continent: null, connectedLocations: [] } });
    return;
  }

  const region = await Region.findById(currentLocation.regionId).lean();
  const continent = region ? await Continent.findById(region.continentId).lean() : null;

  // Get connected locations
  const connectedIds = currentLocation.connectedLocations || [];
  const connectedLocations = await Location.find({ _id: { $in: connectedIds } }).lean();

  res.json({
    status: 'success',
    data: {
      currentLocation,
      region,
      continent,
      connectedLocations,
    },
  });
});

const generateMapSchema = z.object({
  modelProvider: z.enum(['writer', 'context', 'support']).default('writer'),
  prompt: z.string().optional(),
});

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
  const model = modelProvider === 'context'
    ? registry.getContextModel()
    : modelProvider === 'support'
      ? registry.getSupportModel()
      : registry.getWriterModel();

  // Multiverse world: produce a DRAFT (nested nodes) for the customiser — nothing is persisted.
  if (world.mapScale) {
    const { generateMapDraft } = await import('../agents/mapDraftAgent');
    const draft = await generateMapDraft({
      worldDescription: world.description,
      genre: world.genre,
      scale: world.mapScale,
      model,
      language: settings.language,
      hint: prompt,
    });
    res.json({ status: 'success', data: draft });
    return;
  }

  const { generateWorldMap } = await import('../agents/mapAgent');
  const result = await generateWorldMap({
    worldId,
    worldDescription: world.description,
    genre: world.genre,
    model,
    hint: prompt,
  });

  res.json({ status: 'success', data: result });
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

  const nodes = await MapNode.find({ worldId }).sort({ level: 1 }).lean();
  res.json({ status: 'success', data: { scale: world.mapScale ?? null, nodes } });
});

const nodeAreaUnitSchema = z.string().min(1);
const nodeCenterSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const nodeUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  area: z.number().min(0).optional(),
  areaUnit: nodeAreaUnitSchema.optional(),
  pos: nodeCenterSchema.optional(),
  neighborIds: z.array(z.string()).optional(),
  connectedNodeIds: z.array(z.string()).optional(),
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

  const updated = await MapNode.findByIdAndUpdate(nodeId, { $set: req.body }, { returnDocument: 'after' }).lean();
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
  res.json({ status: 'success', data: { deleted: true, count: toDelete.length } });
});

const nodeCreateSchema = z.object({
  parentId: z.string().nullable().optional(),
  tierType: z.enum(['multiverse', 'world', 'planet', 'region', 'location']),
  name: z.string().min(1),
  description: z.string().optional(),
  area: z.number().min(0).optional(),
  areaUnit: nodeAreaUnitSchema.optional(),
  pos: nodeCenterSchema.optional(),
});

router.post('/:worldId/nodes', authMiddleware, validate(nodeCreateSchema), async (req: AuthRequest, res: Response) => {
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
      },
    ],
  });
  res.status(201).json({ status: 'success', data: result });
});

// ── Continent / Region editing (map customiser) ────────────────────────

const centerSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });

const continentUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  terrainType: z.string().optional(),
  climate: z.string().optional(),
  dominantCulture: z.string().optional(),
  area: z.number().min(0).optional(),
  areaUnit: z.string().min(1).optional(),
  center: centerSchema.optional(),
  neighborContinents: z.array(z.string()).optional(),
});

const regionUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  terrainType: z.string().optional(),
  dangerLevel: z.number().min(1).max(10).optional(),
  area: z.number().min(0).optional(),
  areaUnit: z.string().min(1).optional(),
  center: centerSchema.optional(),
  neighborRegions: z.array(z.string()).optional(),
  resources: z.array(z.string()).optional(),
});

const continentCreateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  terrainType: z.string().optional(),
  climate: z.string().optional(),
  dominantCulture: z.string().optional(),
  area: z.number().min(0).optional(),
  areaUnit: z.string().min(1).optional(),
  center: centerSchema.optional(),
});

const regionCreateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  terrainType: z.string().optional(),
  dangerLevel: z.number().min(1).max(10).optional(),
  area: z.number().min(0).optional(),
  areaUnit: z.string().min(1).optional(),
  center: centerSchema.optional(),
});

router.patch('/continent/:continentId', authMiddleware, validate(continentUpdateSchema), async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const continentId = getParam(req, res, 'continentId');
  if (!continentId) return;
  if (!await userOwnsContinent(continentId, userId)) {
    notFound(res, 'Continent not found');
    return;
  }
  const continent = await Continent.findById(continentId).select('worldId').lean();
  if (continent && await worldHasPlaythrough(continent.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }
  const updatedContinent = await Continent.findByIdAndUpdate(continentId, { $set: req.body }, { returnDocument: 'after' }).lean();
  res.json({ status: 'success', data: { continent: updatedContinent } });
});

router.delete('/continent/:continentId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const continentId = getParam(req, res, 'continentId');
  if (!continentId) return;
  if (!await userOwnsContinent(continentId, userId)) {
    notFound(res, 'Continent not found');
    return;
  }
  const continent = await Continent.findById(continentId).select('worldId').lean();
  if (continent && await worldHasPlaythrough(continent.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }
  const regions = await Region.find({ continentId }).select('_id').lean();
  await Region.deleteMany({ continentId });
  await Continent.findByIdAndUpdate(continentId, { $set: { regions: [], deletedAt: new Date() } });
  void regions;
  res.json({ status: 'success', data: { deleted: true } });
});

router.post('/:worldId/continents', authMiddleware, validate(continentCreateSchema), async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const worldId = getParam(req, res, 'worldId');
  if (!worldId) return;
  if (!await userOwnsWorld(worldId, userId)) {
    notFound(res, 'World not found');
    return;
  }
  const continent = await Continent.create({ ...req.body, worldId, regions: [] });
  res.status(201).json({ status: 'success', data: { continent } });
});

router.patch('/region/:regionId', authMiddleware, validate(regionUpdateSchema), async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const regionId = getParam(req, res, 'regionId');
  if (!regionId) return;
  if (!await userOwnsRegion(regionId, userId)) {
    notFound(res, 'Region not found');
    return;
  }
  const region = await Region.findById(regionId).select('continentId').lean();
  const regionContinent = region ? await Continent.findById(region.continentId).select('worldId').lean() : null;
  if (regionContinent && await worldHasPlaythrough(regionContinent.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }
  const updatedRegion = await Region.findByIdAndUpdate(regionId, { $set: req.body }, { returnDocument: 'after' }).lean();
  res.json({ status: 'success', data: { region: updatedRegion } });
});

router.delete('/region/:regionId', authMiddleware, async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const regionId = getParam(req, res, 'regionId');
  if (!regionId) return;
  if (!await userOwnsRegion(regionId, userId)) {
    notFound(res, 'Region not found');
    return;
  }
  const region = await Region.findById(regionId).select('continentId').lean();
  const regionContinent = region ? await Continent.findById(region.continentId).select('worldId').lean() : null;
  if (regionContinent && await worldHasPlaythrough(regionContinent.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }
  await Location.deleteMany({ regionId });
  await Region.findByIdAndUpdate(regionId, { $set: { deletedAt: new Date() } });
  if (region?.continentId) {
    await Continent.findByIdAndUpdate(region.continentId, { $pull: { regions: regionId } });
  }
  res.json({ status: 'success', data: { deleted: true } });
});

router.post('/continent/:continentId/regions', authMiddleware, validate(regionCreateSchema), async (req: AuthRequest, res: Response) => {
  const userId = getUserId(req, res);
  if (!userId) return;
  const continentId = getParam(req, res, 'continentId');
  if (!continentId) return;
  if (!await userOwnsContinent(continentId, userId)) {
    notFound(res, 'Continent not found');
    return;
  }
  const continent = await Continent.findById(continentId).select('worldId').lean();
  if (continent && await worldHasPlaythrough(continent.worldId.toString())) {
    res.status(409).json({ status: 'error', message: WORLD_LOCKED_MESSAGE });
    return;
  }
  const region = await Region.create({ ...req.body, continentId, neighborRegions: [], locations: [] });
  await Continent.findByIdAndUpdate(continentId, { $addToSet: { regions: region._id } });
  res.status(201).json({ status: 'success', data: { region } });
});

export default router;
