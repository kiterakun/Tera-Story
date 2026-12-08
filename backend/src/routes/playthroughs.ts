import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { Playthrough } from '../models/Playthrough';
import { World } from '../models/World';
import { generateChronicleCache } from '../services/chronicleService';
import { checkAchievements } from '../services/achievementService';
import { addXp, XP_REWARDS } from '../services/progressionService';
import { upsertMapNodes, ensureWorldMapSeeded, generateSpawnLocation, resolveSpawnParent } from '../agents/mapAgent';
import { UserSettings } from '../models/UserSettings';
import { createUserProviderRegistry } from '../providers/registry';
import { Chapter } from '../models/Chapter';
import { CombatEncounter } from '../models/CombatEncounter';
import { AppError } from '../utils/AppError';

const router = Router({ mergeParams: true });

// --- Validation Schemas ---

const createPlaythroughSchema = z.object({
  name: z.string().min(1, 'Name is required').trim(),
  spawnNodeId: z.string().optional(),
  premise: z.string().optional(),
});

const updatePlaythroughSchema = z.object({
  name: z.string().min(1).trim().optional(),
  status: z.enum(['active', 'paused', 'completed']).optional(),
  premise: z.string().optional(),
});

// --- Nested Routes (under /api/worlds/:worldId/playthroughs) ---

// GET /api/worlds/:worldId/playthroughs
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { worldId } = req.params;

    // Verify world exists and belongs to user
    const world = await World.findById(worldId).lean();

    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;
    const filter = { worldId, userId };

    const [playthroughs, total] = await Promise.all([
      Playthrough.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      Playthrough.countDocuments(filter),
    ]);

    res.json({ playthroughs, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    console.error('List playthroughs error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/worlds/:worldId/playthroughs
router.post('/', validate(createPlaythroughSchema), async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  let createdPlaythroughId: string | null = null;
  try {
    const userId = req.user!.id;
    const { worldId } = req.params;

    // Verify world exists and belongs to user
    const world = await World.findById(worldId).lean();

    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    if (world.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Seed a minimal world-level skeleton when the world has no map yet, so
    // spawn always has a valid parent (deepest node is never `location` —
    // world-level nodes stop above it). Runs before playthrough creation so a
    // seeding failure cannot leave an orphan playthrough behind. The shared
    // LLM generation flow is preferred (same core as the customiser draft);
    // ensureWorldMapSeeded falls back deterministically on any failure.
    const seedSettings = await UserSettings.findOne({ userId }).lean();
    let seedOpts: Parameters<typeof ensureWorldMapSeeded>[1];
    try {
      if (seedSettings?.aiSettings) {
        const registry = createUserProviderRegistry(seedSettings.aiSettings);
        const handle = registry.getSupportModel();
        seedOpts = {
          model: handle.model,
          providerOptions: handle.providerOptions,
          language: seedSettings.language ?? 'en',
          signal: AbortSignal.timeout(20_000),
        };
      }
    } catch (err) {
      console.warn('[Playthroughs] could not build map-seed model opts — deterministic seed only:', err);
    }
    await ensureWorldMapSeeded(String(worldId), seedOpts);

    // Resolve the spawn REGION before creating anything: the user's picked
    // node (e.g. a planet under the world root) anchors the search — the
    // safest region at/below it wins, and missing tiers are generated down
    // to a region. Invalid explicit picks throw 400 here, before any
    // playthrough document exists.
    const spawnParent = await resolveSpawnParent(
      String(worldId),
      typeof req.body.spawnNodeId === 'string' ? req.body.spawnNodeId : undefined,
      seedOpts?.model
        ? { ...seedOpts, signal: AbortSignal.timeout(20_000) }
        : { language: seedSettings?.language ?? 'en' },
    );

    const created = await Playthrough.create({
      name: req.body.name,
      worldId,
      userId,
      premise: req.body.premise || '',
    });
    createdPlaythroughId = created._id.toString();

    // Spawn: create the starting `location` node under the resolved region
    // (exactly one tier below it) and point currentNodeId at it.
    const parentId = spawnParent._id.toString();
    // Generate a grounded starting place from world + parent context (real
    // name/mandatory metrics) instead of hardcoded placeholders; any failure
    // falls back to the generic spec so spawning never blocks on the LLM.
    let spawnSpec: { name: string; description: string; mandatory: Record<string, unknown> } = {
      name: 'Starting Point',
      description: 'Where the journey begins.',
      mandatory: { type: 'Starting point', population: 0, defense: 0, leader: '' },
    };
    try {
      const parent = spawnParent;
      const settings = seedSettings;
      if (parent && settings?.aiSettings) {
        const registry = createUserProviderRegistry(settings.aiSettings);
        const handle = registry.getSupportModel();
        spawnSpec = await generateSpawnLocation({
          world: { name: world.name, genre: world.genre, description: world.description ?? '' },
          parent: {
            name: parent.name,
            tierType: parent.tierType,
            description: parent.description,
            mandatory: parent.mandatory,
          },
          model: handle.model,
          providerOptions: handle.providerOptions,
          language: settings.language ?? 'en',
          signal: AbortSignal.timeout(20_000),
        });
      }
    } catch (err) {
      console.warn('[Playthroughs] spawn location generation failed — using fallback spec:', err);
    }
    const { nodeIds } = await upsertMapNodes({
      worldId: String(worldId),
      playthroughId: created._id.toString(),
      nodes: [
        {
          parentId,
          tierType: 'location',
          name: spawnSpec.name,
          description: spawnSpec.description,
          status: 'known',
          mandatory: spawnSpec.mandatory,
        },
      ],
    });
    const spawnNodeId = nodeIds[0] ?? null;
    if (!spawnNodeId) {
      throw new AppError('Failed to create the spawn location.', 400);
    }
    const playthrough = await Playthrough.findByIdAndUpdate(
      created._id,
      { $set: { currentNodeId: spawnNodeId } },
      { returnDocument: 'after' },
    );

    res.status(201).json({ playthrough, spawnNodeId });
  } catch (err) {
    // Roll back: a failed spawn must never leave a playthrough without a
    // current location behind.
    if (createdPlaythroughId) {
      await Playthrough.findByIdAndDelete(createdPlaythroughId).catch(() => undefined);
    }
    if (err instanceof AppError) {
      next(err);
      return;
    }
    console.error('Create playthrough error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// --- Standalone Routes (under /api/playthroughs) ---

// GET /api/playthroughs/:id
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const playthrough = await Playthrough.findById(id).lean().populate('worldId', 'name');

    if (!playthrough) {
      res.status(404).json({ error: 'Playthrough not found' });
      return;
    }

    if (playthrough.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json({ playthrough });
  } catch (err) {
    console.error('Get playthrough error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/playthroughs/:id
router.put('/:id', validate(updatePlaythroughSchema), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const playthrough = await Playthrough.findById(id).lean();

    if (!playthrough) {
      res.status(404).json({ error: 'Playthrough not found' });
      return;
    }

    if (playthrough.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const updated = await Playthrough.findByIdAndUpdate(
      id,
      { $set: req.body },
      { returnDocument: 'after' }
    );

    // Trigger chronicle generation + completion rewards on transition to
    // completed (not when already completed — avoids double-award on re-save).
    const wasCompleted = playthrough.status === 'completed';
    if (req.body.status === 'completed' && !wasCompleted) {
      try {
        await generateChronicleCache(id as string);
        await Playthrough.findByIdAndUpdate(id, {
          $set: { completedAt: new Date() },
        });
        // Grant completion XP (also increments totalPlaythroughsCompleted) and
        // check achievements — both awaited so rewards are durable and errors
        // surface instead of becoming floating promises.
        try {
          await addXp(userId, XP_REWARDS.playthrough_complete!, 'playthrough_complete', {
            playthroughId: id as string,
          });
        } catch (xpErr) {
          console.error('Failed to award playthrough completion XP:', xpErr);
        }
        await checkAchievements(userId, {
          type: 'playthrough_completed',
          data: { playthroughId: id },
        });
        // Hidden completion conditions, evaluated from actual play history:
        // pacifist = no won combat encounter; speed_run = last 5 completed
        // scenes created within a 10-minute window.
        try {
          const victoryCount = await CombatEncounter.countDocuments({ playthroughId: id, status: 'victory' });
          if (victoryCount === 0) {
            await checkAchievements(userId, {
              type: 'playthrough_completed',
              data: { condition: 'pacifist_playthrough', playthroughId: id },
            });
          }
          const recent = await Chapter.find({ playthroughId: id, status: 'completed' })
            .sort({ chapterIndex: -1 })
            .limit(5)
            .select('createdAt')
            .lean();
          if (recent.length >= 5) {
            const spanMs =
              new Date(recent[0]!.createdAt).getTime() - new Date(recent[recent.length - 1]!.createdAt).getTime();
            if (spanMs <= 10 * 60 * 1000) {
              await checkAchievements(userId, {
                type: 'playthrough_completed',
                data: { condition: 'speed_run', playthroughId: id },
              });
            }
          }
        } catch (condErr) {
          console.error('Failed hidden completion achievement checks:', condErr);
        }
      } catch (err) {
        console.error('Failed to generate chronicle:', err);
      }
    }

    res.json({ playthrough: updated });
  } catch (err) {
    console.error('Update playthrough error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/playthroughs/:id
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const playthrough = await Playthrough.findById(id).lean();

    if (!playthrough) {
      res.status(404).json({ error: 'Playthrough not found' });
      return;
    }

    if (playthrough.userId.toString() !== userId) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    // Cascade delete related models. Models are imported directly so a real
    // DB error propagates to the error handler instead of being swallowed —
    // silent catches previously left orphaned chapters/characters behind.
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
    ]);
    await Promise.all([
      Arc.deleteMany({ playthroughId: id }),
      Chapter.deleteMany({ playthroughId: id }),
      Character.deleteMany({ playthroughId: id }),
      Item.deleteMany({ playthroughId: id }),
      SpecialItem.deleteMany({ playthroughId: id }),
      Relationship.deleteMany({ playthroughId: id }),
      Organization.deleteMany({ playthroughId: id }),
      CombatEncounter.deleteMany({ playthroughId: id }),
      WhispersCache.deleteMany({ playthroughId: id }),
      Echo.deleteMany({ playthroughId: id }),
      ConsequenceSeed.deleteMany({ playthroughId: id }),
      EventLog.deleteMany({ playthroughId: id }),
      ChapterGenerationState.deleteMany({ playthroughId: id }),
      StoryCard.deleteMany({ playthroughId: id }),
    ]);

    await Playthrough.findByIdAndDelete(id);

    res.json({ message: 'Playthrough deleted successfully' });
  } catch (err) {
    console.error('Delete playthrough error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
