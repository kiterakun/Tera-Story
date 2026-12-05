/**
 * /api/v1/playthroughs/* — director + memory endpoints.
 *
 * GET  /api/v1/playthroughs/:id/director — fetch directorSettings
 * PUT  /api/v1/playthroughs/:id/director — update directorSettings (Zod)
 * GET  /api/v1/playthroughs/:id/memory   — fetch AI-known entity snapshot
 *
 * Mounted under /api/v1 via v1/router so envelope middleware applies.
 */

import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { Playthrough, DEFAULT_DIRECTOR_SETTINGS } from '../models/Playthrough';
import { Character } from '../models/Character';
import { Item } from '../models/Item';
import { SpecialItem } from '../models/SpecialItem';
import { Organization } from '../models/Organization';
import { Location } from '../models/Location';
import { Arc } from '../models/Arc';
import { Chapter } from '../models/Chapter';
import { Relationship } from '../models/Relationship';
import { ConsequenceSeed } from '../models/ConsequenceSeed';
import { World } from '../models/World';
import { logger } from '../utils/logger';

const router = Router();

const playthroughIdParam = z.object({
  id: z.string().refine((s) => mongoose.Types.ObjectId.isValid(s), { message: 'Invalid id' }),
});

const directorUpdateSchema = z
  .object({
    tone: z.enum(['serious', 'balanced', 'whimsical']).optional(),
    pacing: z.enum(['slow', 'normal', 'fast']).optional(),
    narrativeStyle: z.enum(['storytelling', 'deep', 'balanced']).optional(),
  })
  .strict();

// GET /api/v1/playthroughs/:id/director
router.get(
  '/:id/director',
  validate(playthroughIdParam, 'params'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params as z.infer<typeof playthroughIdParam>;
      const userId = req.user!.id;
      const pt = await Playthrough.findOne({ _id: id, userId, deletedAt: null })
        .select('directorSettings')
        .lean();
      if (!pt) {
        res.status(404).json({ error: 'Playthrough not found' });
        return;
      }
      const director = pt.directorSettings ?? DEFAULT_DIRECTOR_SETTINGS;
      res.json({ director });
    } catch (err) {
      logger.error({ err }, 'Get director settings error');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// PUT /api/v1/playthroughs/:id/director
router.put(
  '/:id/director',
  validate(playthroughIdParam, 'params'),
  validate(directorUpdateSchema),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params as z.infer<typeof playthroughIdParam>;
      const userId = req.user!.id;
      const updates = req.body as z.infer<typeof directorUpdateSchema>;
      const setUpdate: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(updates)) {
        setUpdate[`directorSettings.${k}`] = v;
      }
      const pt = await Playthrough.findOneAndUpdate(
        { _id: id, userId, deletedAt: null },
        { $set: setUpdate },
        { returnDocument: 'after' },
      )
        .select('directorSettings')
        .lean();
      if (!pt) {
        res.status(404).json({ error: 'Playthrough not found' });
        return;
      }
      res.json({ director: pt.directorSettings });
    } catch (err) {
      logger.error({ err }, 'Update director settings error');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

// GET /api/v1/playthroughs/:id/memory
// Returns everything the context agent loads into memory for this playthrough:
// world + resource templates, arcs & chapters, characters (with dynamic stats /
// resources), items, special items, organizations, relationships, mature
// consequences, and the current location. Read-only.
router.get(
  '/:id/memory',
  validate(playthroughIdParam, 'params'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params as z.infer<typeof playthroughIdParam>;
      const userId = req.user!.id;
      const pt = await Playthrough.findOne({ _id: id, userId, deletedAt: null })
        .select('worldId currentLocationId premise directorSettings')
        .lean();
      if (!pt) {
        res.status(404).json({ error: 'Playthrough not found' });
        return;
      }

      // World + resource templates (the "tài nguyên" definitions loaded into
      // memory). Items/special items belong to the protagonist and are scoped
      // by playthroughId only — they have no `userId` field, so filtering by
      // userId (the old bug) never matched and they never showed up here.
      const [world, characters, items, specialItems, organizations, arcs, allChapters, relationships, consequences, currentLocation] =
        await Promise.all([
          World.findById(pt.worldId)
            .select('name genre description resourceTemplates locationResourceTemplates')
            .lean(),
          Character.find({ playthroughId: id, archivedAt: null, deletedAt: null })
            .select('name role status dynamicStats')
            .limit(200)
            .lean(),
          Item.find({ playthroughId: id, archivedAt: null, deletedAt: null })
            .select('name rarity status')
            .limit(200)
            .lean(),
          SpecialItem.find({ playthroughId: id, archivedAt: null, deletedAt: null })
            .select('name category rarity status')
            .limit(200)
            .lean(),
          Organization.find({ playthroughId: id, archivedAt: null, deletedAt: null })
            .select('name type status')
            .limit(100)
            .lean(),
          Arc.find({ playthroughId: id })
            .sort({ arcIndex: 1 })
            .select('title summary arcIndex status')
            .lean(),
          // Chapters without their (potentially large) `content` — we only need
          // index/status/token metadata to show what is loaded into memory.
          Chapter.find({ playthroughId: id })
            .sort({ arcIndex: 1, chapterIndex: 1 })
            .select('arcId chapterIndex status metadata.contextTokens')
            .lean(),
          Relationship.find({ playthroughId: id, deletedAt: null })
            .select('characterA characterB type intensity')
            .limit(200)
            .lean(),
          ConsequenceSeed.find({ playthroughId: id, activated: false })
            .select('description impact tags triggerChapterIndex')
            .limit(100)
            .lean(),
          pt.currentLocationId
            ? Location.findOne({ _id: pt.currentLocationId, deletedAt: null })
                .select('name description type status')
                .lean()
            : Promise.resolve(null),
        ]);

      // Current arc = the active one, else the most recent by arcIndex.
      const currentArcDoc = arcs.find((a) => a.status === 'active') ?? arcs[arcs.length - 1] ?? null;

      // Chapter counts per arc + the current arc's chapter list.
      const chapterCountByArc = new Map<string, number>();
      for (const ch of allChapters) {
        const key = ch.arcId.toString();
        chapterCountByArc.set(key, (chapterCountByArc.get(key) ?? 0) + 1);
      }
      const currentArcIdStr = currentArcDoc ? currentArcDoc._id.toString() : null;
      const chapters = currentArcIdStr
        ? allChapters
            .filter((ch) => ch.arcId.toString() === currentArcIdStr)
            .map((ch) => ({
              chapterIndex: ch.chapterIndex,
              status: ch.status,
              contextTokens: ch.metadata?.contextTokens ?? null,
            }))
        : [];

      const arcsOut = arcs.map((a) => ({
        arcIndex: a.arcIndex,
        title: a.title,
        summary: a.summary ?? '',
        status: a.status,
        chapterCount: chapterCountByArc.get(a._id.toString()) ?? 0,
      }));

      // Resolve relationship character names from the loaded character list.
      const charName = new Map(characters.map((c) => [c._id.toString(), c.name]));
      const relationshipsOut = relationships.map((r) => ({
        characterA: charName.get(r.characterA.toString()) ?? 'Unknown',
        characterB: charName.get(r.characterB.toString()) ?? 'Unknown',
        type: r.type,
        intensity: r.intensity,
      }));

      // Resource template subset (serializable).
      const mapTemplate = (t: {
        key: string;
        type: string;
        displayFormat?: string;
        min?: number;
        max?: number;
        defaultValue?: string | number;
        options?: string[];
      }) => ({
        key: t.key,
        type: t.type,
        ...(t.displayFormat ? { displayFormat: t.displayFormat } : {}),
        ...(t.min !== undefined ? { min: t.min } : {}),
        ...(t.max !== undefined ? { max: t.max } : {}),
        ...(t.defaultValue !== undefined ? { defaultValue: t.defaultValue } : {}),
        ...(t.options && t.options.length > 0 ? { options: t.options } : {}),
      });

      res.json({
        world: world
          ? {
              name: world.name,
              genre: world.genre,
              description: world.description,
              resourceTemplates: (world.resourceTemplates ?? []).map(mapTemplate),
              locationResourceTemplates: (world.locationResourceTemplates ?? []).map(mapTemplate),
            }
          : null,
        premise: pt.premise || null,
        directorSettings: pt.directorSettings ?? null,
        arcs: arcsOut,
        currentArc: currentArcDoc
          ? { arcIndex: currentArcDoc.arcIndex, title: currentArcDoc.title, status: currentArcDoc.status }
          : null,
        chapters,
        characters,
        items,
        specialItems,
        organizations,
        relationships: relationshipsOut,
        consequences,
        currentLocation,
      });
    } catch (err) {
      logger.error({ err }, 'Get memory snapshot error');
      res.status(500).json({ error: 'Internal server error' });
    }
  },
);

export default router;
