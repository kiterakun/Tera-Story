import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Character } from '../models/Character';
import { buildDynamicStatsFromInput, buildSubsetStatsFromInput } from '../services/characterService';
import { queueImageGeneration } from '../services/imageService';

const router = Router();

// Safe model access — Playthrough may be created by a parallel task (T11)
function getPlaythroughModel() {
  return (
    mongoose.models['Playthrough'] ||
    mongoose.model('Playthrough', new mongoose.Schema({}, { strict: false }))
  );
}

// GET /api/playthroughs/:playthroughId/characters — list characters for a playthrough
router.get(
  '/playthroughs/:playthroughId/characters',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { playthroughId } = req.params;

      // Verify user owns the playthrough
      const Playthrough = getPlaythroughModel();
      const playthrough = await Playthrough.findById(playthroughId).lean();

      if (!playthrough) {
        res.status(404).json({ error: 'Playthrough not found' });
        return;
      }

      if ((playthrough as Record<string, unknown>).userId?.toString() !== userId) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
      const skip = (page - 1) * limit;
      const filter = { playthroughId };

      const [characters, total] = await Promise.all([
        Character.find(filter).skip(skip).limit(limit).lean(),
        Character.countDocuments(filter),
      ]);

      res.json({ characters, total, page, limit, totalPages: Math.ceil(total / limit) });
    } catch (err) {
      console.error('List characters error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// POST /api/playthroughs/:playthroughId/characters — create character
router.post(
  '/playthroughs/:playthroughId/characters',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { playthroughId } = req.params;
      // NOTE: `movement` is AI-managed (set by story tools when the narrative
      // grants flight/teleport/a mount). It is deliberately NOT accepted from
      // clients here — a `movement` field in the body is ignored.
      const { name, role, description, background, personality, goals, appearance, dynamicStats } = req.body;

      // Validate required fields
      if (!name || typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ error: 'Name is required' });
        return;
      }

      if (!role || !['protagonist', 'npc'].includes(role)) {
        res.status(400).json({ error: 'Role must be "protagonist" or "npc"' });
        return;
      }

      // Exactly one protagonist per playthrough (active, non-archived). A
      // duplicate makes every findOne({role:'protagonist'}) arbitrary.
      if (role === 'protagonist') {
        const existingProtagonist = await Character.findOne({
          playthroughId,
          role: 'protagonist',
          archivedAt: null,
        }).lean();
        if (existingProtagonist) {
          res.status(409).json({ error: 'This playthrough already has a protagonist' });
          return;
        }
      }

      // Get worldId from Playthrough
      const Playthrough = getPlaythroughModel();
      const playthrough = await Playthrough.findById(playthroughId).lean();

      if (!playthrough) {
        res.status(404).json({ error: 'Playthrough not found' });
        return;
      }

      const ptObj = playthrough as Record<string, unknown>;

      if (ptObj.userId?.toString() !== userId) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const worldId = ptObj.worldId as mongoose.Types.ObjectId;

      if (!worldId) {
        res.status(400).json({ error: 'Playthrough has no associated world' });
        return;
      }

      // Initialize dynamic stats: use client-provided values (validated against
      // the world's resourceTemplates) when present, otherwise template defaults.
      // Completeness is role-scoped: the protagonist must carry every template
      // stat (strict build); a manually created NPC may carry a subset — only
      // the stats actually provided are persisted, nothing is default-filled.
      const providedStats = Array.isArray(dynamicStats) ? dynamicStats : undefined;
      let stats;
      try {
        // NPCs always use the subset builder — including "no stats supplied",
        // which yields an empty sheet rather than template defaults. Only the
        // protagonist path keeps the strict builder (defaults when omitted).
        stats = role === 'npc'
          ? await buildSubsetStatsFromInput(worldId.toString(), providedStats ?? [])
          : await buildDynamicStatsFromInput(worldId.toString(), providedStats);
      } catch (statErr) {
        res.status(400).json({
          error: statErr instanceof Error ? statErr.message : 'Invalid character stats',
        });
        return;
      }

      const character = await Character.create({
        name: name.trim(),
        description: description || '',
        role,
        playthroughId,
        worldId,
        userId,
        dynamicStats: stats,
        background: background || '',
        personality: personality || '',
        goals: goals || '',
        appearance: appearance || '',
      });

      // Fire-and-forget image generation. Compose description + appearance
      // so manually created portraits use the entered physical details.
      const imageDescription = [description, appearance]
        .filter(Boolean)
        .join(' ')
        .trim() || 'A mysterious character in a story world';
      queueImageGeneration(
        { name: name.trim(), description: imageDescription },
        'character',
        character._id.toString(),
        worldId.toString(),
        userId
      );


      res.status(201).json({ character });
    } catch (err) {
      console.error('Create character error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// GET /api/characters/:id — get single character
router.get(
  '/characters/:id',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const character = await Character.findById(id).lean();

      if (!character) {
        res.status(404).json({ error: 'Character not found' });
        return;
      }

      if (character.userId.toString() !== userId) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      res.json({ character });
    } catch (err) {
      console.error('Get character error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// PUT /api/characters/:id — update character
router.put(
  '/characters/:id',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;
      // `movement` is AI-managed (story tools only) — never accepted here.
      const { name, description, imageUrl, status, role, background, personality, goals, appearance } = req.body;

      const character = await Character.findById(id).lean();

      if (!character) {
        res.status(404).json({ error: 'Character not found' });
        return;
      }

      if (character.userId.toString() !== userId) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      const update: Record<string, unknown> = {};
      if (name !== undefined) update.name = name;
      if (description !== undefined) update.description = description;
      if (imageUrl !== undefined) update.imageUrl = imageUrl;
      if (status !== undefined) update.status = status;
      if (role !== undefined) update.role = role;
      if (background !== undefined) update.background = background;
      if (personality !== undefined) update.personality = personality;
      if (goals !== undefined) update.goals = goals;
      if (appearance !== undefined) update.appearance = appearance;

      const updated = await Character.findByIdAndUpdate(
        id,
        { $set: update },
        { returnDocument: 'after', runValidators: true }
      ).lean();

      res.json({ character: updated });
    } catch (err) {
      if (err instanceof Error && (err.name === 'ValidationError' || err.name === 'CastError')) {
        res.status(400).json({ error: err.message });
        return;
      }
      console.error('Update character error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// DELETE /api/characters/:id — soft delete character
router.delete(
  '/characters/:id',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const character = await Character.findById(id).lean();

      if (!character) {
        res.status(404).json({ error: 'Character not found' });
        return;
      }

      if (character.userId.toString() !== userId) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      await Character.findByIdAndUpdate(id, { deletedAt: new Date() });

      res.json({ message: 'Character deleted' });
    } catch (err) {
      console.error('Delete character error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

export default router;
