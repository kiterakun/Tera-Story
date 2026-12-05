/**
 * Discover routes — public browse + fork of shared worlds and playthroughs.
 *
 * Public reads (no auth):
 *  - GET /api/discover/worlds            → search / list public worlds
 *  - GET /api/discover/worlds/:id        → public world + its shared playthroughs
 * Authenticated:
 *  - POST /api/discover/worlds/:id/fork        → fork a public world
 *  - POST /api/discover/playthroughs/:id/fork  → fork a shared playthrough
 *
 * Mounted BEFORE the broad authenticated /api routers so the reads stay public.
 */

import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { World } from '../models/World';
import { Playthrough } from '../models/Playthrough';
import { Chapter } from '../models/Chapter';
import { ShareToken } from '../models/ShareToken';
import { forkWorld, forkPlaythrough } from '../services/forkService';
import { logger } from '../utils/logger';

const router = Router();

const idParam = z.object({
  id: z.string().refine((s) => mongoose.Types.ObjectId.isValid(s), { message: 'Invalid id' }),
});

/** Distinct playthrough ids of a world that currently have an active share token. */
async function sharedPlaythroughIds(worldId: string): Promise<string[]> {
  const pts = await Playthrough.find({ worldId }).select('_id').lean();
  if (pts.length === 0) return [];
  const ids = pts.map((p) => String(p._id));
  const tokens = await ShareToken.find({
    playthroughId: { $in: ids },
    expiresAt: { $gt: new Date() },
  })
    .select('playthroughId')
    .lean();
  return [...new Set(tokens.map((t) => String(t.playthroughId)))];
}

// GET /api/discover/worlds — search / list public worlds.
router.get('/worlds', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const genre = typeof req.query.genre === 'string' ? req.query.genre : '';
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(60, Math.max(1, parseInt(req.query.limit as string) || 24));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = { visibility: 'public' };
    if (genre) filter.genre = genre;
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { description: rx }];
    }

    const [worlds, total] = await Promise.all([
      World.find(filter)
        .select('name description genre imageUrl visibility createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      World.countDocuments(filter),
    ]);

    res.json({ worlds, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (err) {
    logger.error({ err }, 'Discover list worlds error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/discover/worlds/:id — public world + its shared playthroughs.
router.get('/worlds/:id', validate(idParam, 'params'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params as z.infer<typeof idParam>;
    const world = await World.findOne({ _id: id, visibility: 'public' })
      .select('name description genre imageUrl resourceTemplates createdAt')
      .lean();
    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    const sharedIds = await sharedPlaythroughIds(id);
    const playthroughs =
      sharedIds.length > 0
        ? await Promise.all(
            sharedIds.map(async (pid) => {
              const [pt, chapterCount] = await Promise.all([
                Playthrough.findById(pid).select('name status completedAt createdAt updatedAt').lean(),
                Chapter.countDocuments({ playthroughId: pid }),
              ]);
              return pt ? { ...pt, chapterCount } : null;
            }),
          ).then((rows) => rows.filter((r): r is NonNullable<typeof r> => r !== null))
        : [];

    res.json({ world, playthroughs });
  } catch (err) {
    logger.error({ err }, 'Discover world detail error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/discover/worlds/:id/fork — fork a public world into the caller's account.
router.post(
  '/worlds/:id/fork',
  authMiddleware,
  validate(idParam, 'params'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params as z.infer<typeof idParam>;
      const world = await World.findOne({ _id: id, visibility: 'public' }).select('_id').lean();
      if (!world) {
        res.status(404).json({ error: 'World not found' });
        return;
      }
      const { worldId } = await forkWorld(id, req.user!.id);
      res.status(201).json({ worldId: String(worldId) });
    } catch (err) {
      logger.error({ err }, 'Fork world error');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// POST /api/discover/playthroughs/:id/fork — fork a shared playthrough (+ its world).
router.post(
  '/playthroughs/:id/fork',
  authMiddleware,
  validate(idParam, 'params'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params as z.infer<typeof idParam>;
      // Must be a shared playthrough: an active share token must exist.
      const token = await ShareToken.findOne({
        playthroughId: id,
        expiresAt: { $gt: new Date() },
      })
        .select('_id')
        .lean();
      if (!token) {
        res.status(404).json({ error: 'Shared playthrough not found' });
        return;
      }
      const { worldId, playthroughId } = await forkPlaythrough(id, req.user!.id);
      res.status(201).json({ worldId: String(worldId), playthroughId: String(playthroughId) });
    } catch (err) {
      logger.error({ err }, 'Fork playthrough error');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;