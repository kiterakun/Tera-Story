import { Router, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { World } from '../models/World';
import { Playthrough } from '../models/Playthrough';
import { SpecialItemTemplate } from '../models/SpecialItemTemplate';
import { WORLD_TEMPLATES, WORLD_TEMPLATE_LIST } from '../seed/worldTemplates';
import playthroughsRouter from './playthroughs';
import { queueImageGeneration } from '../services/imageService';

const router = Router();

// Mount nested playthroughs routes
router.use('/:worldId/playthroughs', playthroughsRouter);

// --- Validation Schemas ---

type ResourceTemplateInput = {
  key: string;
  type: 'number' | 'text' | 'progress' | 'enum' | 'pool' | 'object';
  min?: number;
  max?: number;
  defaultValue?: string | number;
  displayFormat?: string;
  options?: string[];
  children?: ResourceTemplateInput[];
};

const resourceTemplateSchema: z.ZodType<ResourceTemplateInput> = z.object({
  key: z.string().min(1),
  type: z.enum(['number', 'text', 'progress', 'enum', 'pool', 'object']),
  min: z.number().optional(),
  max: z.number().optional(),
  defaultValue: z.union([z.string(), z.number()]).optional(),
  displayFormat: z.string().optional(),
  options: z.array(z.string()).optional(),
  children: z.lazy(() => z.array(resourceTemplateSchema)).optional(),
}).superRefine((data, ctx) => {
  if (data.type === 'enum') {
    if (!data.options || data.options.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'options array is required and must be non-empty for enum type',
        path: ['options'],
      });
    }
    if (data.defaultValue !== undefined) {
      if (typeof data.defaultValue !== 'string') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'defaultValue must be a string for enum type',
          path: ['defaultValue'],
        });
      } else if (data.options && data.options.length > 0 && !data.options.includes(data.defaultValue)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `defaultValue "${data.defaultValue}" must be one of the options`,
          path: ['defaultValue'],
        });
      }
    }
  } else if (data.type === 'text') {
    if (data.defaultValue !== undefined && typeof data.defaultValue !== 'string') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'defaultValue must be a string for text type',
        path: ['defaultValue'],
      });
    }
  } else if (data.type !== 'object') {
    if (data.defaultValue !== undefined && typeof data.defaultValue !== 'number') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'defaultValue must be a number for non-enum, non-object types',
        path: ['defaultValue'],
      });
    }
  }
});


const organizationTemplateSchema = z.object({
  type: z.string().min(1),
  description: z.string().optional(),
  // Every organization type needs at least one stat — a type with an empty
  // stat list would force every organization of that type to stat-less.
  defaultStats: z.array(resourceTemplateSchema).min(1, 'Each organization template needs at least one default stat'),
});

// A template that cannot drive createSpecialItem must never be persisted:
// a whitespace-only category collapses to a blank normalized key, duplicate
// field names make customFields ambiguous, and an enum without options can
// never validate a value. The same schema backs create + update so the rule
// cannot be bypassed by editing a world afterwards.
const specialItemFieldInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Field name is required'),
    type: z.enum(['text', 'number', 'enum']),
    options: z.array(z.string().trim().min(1)).optional(),
    required: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'enum' && (!data.options || data.options.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enum fields need at least one option',
        path: ['options'],
      });
    }
  });

const specialItemTemplateInputSchema = z
  .object({
    category: z.string().trim().min(1, 'Category is required'),
    description: z.string().optional(),
    fields: z.array(specialItemFieldInputSchema).optional(),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (const [index, field] of (data.fields ?? []).entries()) {
      const key = field.name.trim().toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate field name "${field.name}"`,
          path: ['fields', index, 'name'],
        });
      }
      seen.add(key);
    }
  });

// A world MUST ship with all three template kinds (≥1 each): character stats,
// organization types, and special-item categories. An empty kind left every
// generated entity stat-less (or on global fallbacks). Professional worlds
// will carry 3–4 of each kind; the hard floor is 1. `specialItemTemplates`
// arrives alongside the body (its own collection), so it is validated here
// and consumed by the create handler from the parsed data.
const createWorldSchema = z.object({
  name: z.string().min(1, 'Name is required').trim(),
  description: z.string().optional(),
  genre: z.enum(['fantasy', 'sci-fi', 'wuxia', 'modern', 'custom']),
  imageUrl: z.string().url().optional(),
  totalArea: z.number().positive().optional(),
  areaUnit: z.string().min(1).optional(),
  resourceTemplates: z.array(resourceTemplateSchema).min(1, 'A world needs at least one character stat template'),
  locationResourceTemplates: z.array(resourceTemplateSchema).optional(),
  organizationTemplates: z.array(organizationTemplateSchema).min(1, 'A world needs at least one organization template'),
  specialItemTemplates: z.array(specialItemTemplateInputSchema).min(1, 'A world needs at least one special-item template category'),
  mapScale: z.enum(['multiverse', 'world', 'planet', 'super-continent']),
});

const updateWorldSchema = z.object({
  name: z.string().min(1).trim().optional(),
  description: z.string().optional(),
  genre: z.enum(['fantasy', 'sci-fi', 'wuxia', 'modern', 'custom']).optional(),
  imageUrl: z.string().url().nullable().optional(),
  totalArea: z.number().positive().nullable().optional(),
  areaUnit: z.string().min(1).nullable().optional(),
  // Updates may omit a kind, but sending one means sending a non-empty list —
  // a world can never be edited back into a template-less state.
  resourceTemplates: z.array(resourceTemplateSchema).min(1).optional(),
  locationResourceTemplates: z.array(resourceTemplateSchema).optional(),
  organizationTemplates: z.array(organizationTemplateSchema).min(1).optional(),
  specialItemTemplates: z.array(specialItemTemplateInputSchema).min(1).optional(),
});

// --- Routes ---

// POST /api/worlds/from-template/:templateId (BEFORE /:id to avoid conflicts)
router.post('/from-template/:templateId', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const templateId = req.params.templateId as string;

    const template = WORLD_TEMPLATES[templateId];

    if (!template) {
      res.status(404).json({ error: `Template '${templateId}' not found. Available: ${Object.keys(WORLD_TEMPLATES).join(', ')}` });
      return;
    }

    const world = await World.create({
      name: template.name,
      description: template.description,
      genre: template.genre,
      mapScale: template.mapScale,
      userId,
      resourceTemplates: template.resourceTemplates,
      ...(template.locationResourceTemplates ? { locationResourceTemplates: template.locationResourceTemplates } : {}),
      ...(template.organizationTemplates ? { organizationTemplates: template.organizationTemplates } : {}),
    });

    // Create special item templates as separate documents if template has them
    if (template.specialItemTemplates && template.specialItemTemplates.length > 0) {
      const templateDocs = template.specialItemTemplates.map((t) => ({
        worldId: world._id,
        category: t.category,
        description: t.description,
        fields: t.fields || [],
      }));
      await SpecialItemTemplate.insertMany(templateDocs);
    }

    // Return world with templates
    const specialItemTemplates = await SpecialItemTemplate.find({ worldId: world._id }).lean();

    // Queue world image generation
    queueImageGeneration(
      { name: world.name, description: template.description || 'A mysterious world' },
      'world',
      world._id.toString(),
      world._id.toString(),
      userId
    );

    res.status(201).json({ world, specialItemTemplates });
  } catch (err) {
    console.error('Create world from template error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/worlds
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;
    const filter = { userId };

    const [worlds, total] = await Promise.all([
      World.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      World.countDocuments(filter),
    ]);

    res.json({ worlds, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error('List worlds error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/worlds/templates — quick-start template gallery metadata (BEFORE /:id)
router.get('/templates', (_req: AuthRequest, res: Response): void => {
  const templates = WORLD_TEMPLATE_LIST.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    genre: t.genre,
    mapScale: t.mapScale,
    resourceCount: t.resourceTemplates.length,
    locationResourceCount: t.locationResourceTemplates?.length ?? 0,
    specialItemCount: t.specialItemTemplates?.length ?? 0,
    organizationCount: t.organizationTemplates?.length ?? 0,
  }));
  res.json({ templates });
});

// GET /api/worlds/templates/:templateId — full template detail (BEFORE /:id)
router.get('/templates/:templateId', (req: AuthRequest, res: Response): void => {
  const template = WORLD_TEMPLATES[req.params.templateId as string];
  if (!template) {
    res.status(404).json({ error: `Template '${req.params.templateId}' not found` });
    return;
  }
  res.json({ template });
});

// GET /api/worlds/:id
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const world = await World.findById(id).lean();

    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Return world with its special item templates
    const specialItemTemplates = await SpecialItemTemplate.find({ worldId: id }).lean();
    res.json({ world, specialItemTemplates });
  } catch (err) {
    console.error('Get world error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/worlds
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const parsed = createWorldSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.issues,
      });
      return;
    }

    const { specialItemTemplates: sitData, ...worldData } = parsed.data;
    const world = await World.create({
      ...worldData,
      userId,
    });

    // Special-item templates are mandatory (≥1, enforced by the schema) and
    // live in their own collection — create them alongside the world.
    if (Array.isArray(sitData) && sitData.length > 0) {
      const templateDocs = sitData.map((t) => ({
        worldId: world._id,
        category: t.category,
        description: t.description || '',
        fields: t.fields || [],
      }));
      await SpecialItemTemplate.insertMany(templateDocs);
    }

    const specialItemTemplates = await SpecialItemTemplate.find({ worldId: world._id }).lean();

    // Queue world image generation
    queueImageGeneration(
      { name: world.name, description: parsed.data.description || 'A mysterious world' },
      'world',
      world._id.toString(),
      world._id.toString(),
      userId
    );

    // The map (multi-tier node tree) is built afterwards in the map customiser.
    res.status(201).json({ world, specialItemTemplates });
  } catch (err) {
    console.error('Create world error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/worlds/:id
router.put('/:id', validate(updateWorldSchema), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const world = await World.findById(id).lean();

    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Lock world editing once it has playthroughs (prevents breaking active stories).
    const playthroughCount = await Playthrough.countDocuments({ worldId: id });
    if (playthroughCount > 0) {
      res.status(409).json({ error: 'World cannot be edited while it has playthroughs.' });
      return;
    }

    // Special item templates live in their own collection — sync them separately.
    const { specialItemTemplates: sitData, ...worldData } = req.body;
    const updated = await World.findByIdAndUpdate(
      id,
      { $set: worldData },
      { returnDocument: 'after' }
    );

    if (Array.isArray(sitData)) {
      await SpecialItemTemplate.deleteMany({ worldId: id });
      if (sitData.length > 0) {
        const templateDocs = sitData.map((t: { category: string; description?: string; fields?: unknown[] }) => ({
          worldId: updated!._id,
          category: t.category,
          description: t.description || '',
          fields: t.fields || [],
        }));
        await SpecialItemTemplate.insertMany(templateDocs);
      }
    }

    const specialItemTemplates = await SpecialItemTemplate.find({ worldId: id }).lean();

    res.json({ world: updated, specialItemTemplates });
  } catch (err) {
    console.error('Update world error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/worlds/:id
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const world = await World.findById(id).lean();

    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Cascade delete everything belonging to this world: the playthroughs and
    // all their playthrough-scoped children, plus the world-level geography and
    // special item templates. Without this, deleting a world orphaned chapters,
    // characters, items, etc. (Playthrough.deleteMany does not cascade).
    // Include soft-deleted playthroughs too. The `deletedAt: null` pre-hook
    // would otherwise hide them from both the find and the deleteMany, leaving
    // their children orphaned. Adding `deletedAt` to each filter bypasses the
    // hook injection (it only injects when `deletedAt` is absent).
    const [activePts, deletedPts] = await Promise.all([
      Playthrough.find({ worldId: id, deletedAt: null }).select('_id').lean(),
      Playthrough.find({ worldId: id, deletedAt: { $ne: null } }).select('_id').lean(),
    ]);
    const playthroughIds = [...activePts, ...deletedPts].map((p) => p._id);
    const [
      { Arc },
      { Chapter },
      { Character },
      { Item },
      { SpecialItem },
      { Relationship },
      { Organization },
      { CombatEncounter },
      { WhispersCache },
      { Echo },
      { ConsequenceSeed },
      { EventLog },
      { ChapterGenerationState },
      { StoryCard },
      { MapNode },
    ] = await Promise.all([
      import('../models/Arc'),
      import('../models/Chapter'),
      import('../models/Character'),
      import('../models/Item'),
      import('../models/SpecialItem'),
      import('../models/Relationship'),
      import('../models/Organization'),
      import('../models/CombatEncounter'),
      import('../models/WhispersCache'),
      import('../models/Echo'),
      import('../models/ConsequenceSeed'),
      import('../models/EventLog'),
      import('../models/ChapterGenerationState'),
      import('../models/StoryCard'),
      import('../models/MapNode'),
    ]);
    await Promise.all([
      ...(playthroughIds.length > 0
        ? [
            Arc.deleteMany({ playthroughId: { $in: playthroughIds } }),
            Chapter.deleteMany({ playthroughId: { $in: playthroughIds } }),
            Character.deleteMany({ playthroughId: { $in: playthroughIds } }),
            Item.deleteMany({ playthroughId: { $in: playthroughIds } }),
            SpecialItem.deleteMany({ playthroughId: { $in: playthroughIds } }),
            Relationship.deleteMany({ playthroughId: { $in: playthroughIds } }),
            Organization.deleteMany({ playthroughId: { $in: playthroughIds } }),
            CombatEncounter.deleteMany({ playthroughId: { $in: playthroughIds } }),
            WhispersCache.deleteMany({ playthroughId: { $in: playthroughIds } }),
            Echo.deleteMany({ playthroughId: { $in: playthroughIds } }),
            ConsequenceSeed.deleteMany({ playthroughId: { $in: playthroughIds } }),
            EventLog.deleteMany({ playthroughId: { $in: playthroughIds } }),
            ChapterGenerationState.deleteMany({ playthroughId: { $in: playthroughIds } }),
            StoryCard.deleteMany({ playthroughId: { $in: playthroughIds } }),
          ]
        : []),
      MapNode.deleteMany({ worldId: id }),
      // Delete both active and soft-deleted playthroughs (deletedAt in filter
      // bypasses the soft-delete pre-hook so the rows are actually removed).
      Playthrough.deleteMany({ worldId: id, deletedAt: null }),
      Playthrough.deleteMany({ worldId: id, deletedAt: { $ne: null } }),
      SpecialItemTemplate.deleteMany({ worldId: id }),
    ]);

    await World.findByIdAndDelete(id);

    res.json({ message: 'World deleted successfully' });
  } catch (err) {
    console.error('Delete world error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- World sharing (visibility + token) ---

// GET /api/worlds/:id/share — current share state.
router.get('/:id/share', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const world = await World.findById(id).select('userId visibility shareToken').lean();
    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }
    // Only the owner may read a world's share state.
    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    res.json({ visibility: world.visibility, token: world.shareToken ?? null });
  } catch (err) {
    console.error('Get world share error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/worlds/:id/share — make the world public (idempotent), return its token.
router.post('/:id/share', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const world = await World.findById(id).lean();
    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }
    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    const token = world.shareToken ?? randomBytes(32).toString('base64url');
    await World.updateOne(
      { _id: id },
      { $set: { visibility: 'public', shareToken: token } },
    );
    res.json({ visibility: 'public', token });
  } catch (err) {
    console.error('Share world error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/worlds/:id/share — make the world private again.
router.delete('/:id/share', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const world = await World.findById(id).lean();
    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }
    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    await World.updateOne({ _id: id }, { $set: { visibility: 'private' }, $unset: { shareToken: '' } });
    res.json({ visibility: 'private', token: null });
  } catch (err) {
    console.error('Unshare world error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
