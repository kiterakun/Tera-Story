import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { CombatEncounter } from '../models/CombatEncounter';
import { resolveCombatAction } from '../services/combatService';
import { createUserProviderRegistry } from '../providers/registry';
import { UserSettings } from '../models/UserSettings';
import { buildWorldSnapshot } from '../services/story/worldSnapshot';
import { getCachedSnapshot, setCachedSnapshot } from '../services/story/snapshotCache';
import { Chapter } from '../models/Chapter';

const router = Router();

function getPlaythroughModel() {
  return (
    mongoose.models['Playthrough'] ||
    mongoose.model('Playthrough', new mongoose.Schema({}, { strict: false }))
  );
}

// GET /api/playthroughs/:playthroughId/combat — get active combat
router.get(
  '/playthroughs/:playthroughId/combat',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { playthroughId } = req.params;

      const Playthrough = getPlaythroughModel();
      const playthrough = await Playthrough.findById(playthroughId).lean();
      if (!playthrough) { res.status(404).json({ error: 'Playthrough not found' }); return; }
      if ((playthrough as Record<string, unknown>).userId?.toString() !== userId) { res.status(403).json({ error: 'Forbidden' }); return; }

      const combat = await CombatEncounter.findOne({ playthroughId, status: 'active' }).lean();
      res.json({ combat: combat || null });
    } catch (err) {
      console.error('Get combat error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// POST /api/combat/:combatId/action — player performs a combat action
router.post(
  '/combat/:combatId/action',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const combatId = req.params.combatId as string;
      const { action } = req.body;

      if (!action || typeof action !== 'string') {
        res.status(400).json({ error: 'action is required' });
        return;
      }

      // Get user's AI settings for combat narration model
      const settings = await UserSettings.findOne({ userId }).lean();
      if (!settings || !settings.aiSettings) {
        res.status(400).json({ error: 'AI settings not configured' });
        return;
      }

      const registry = createUserProviderRegistry(settings.aiSettings);
      const writerHandle = registry.getWriterModel();

      // Get playthrough & validate ownership
      const combat = await CombatEncounter.findById(combatId).lean();
      if (!combat) { res.status(404).json({ error: 'Combat not found' }); return; }

      const Playthrough = getPlaythroughModel();
      const playthrough = await Playthrough.findById(combat.playthroughId).lean();
      if (!playthrough) { res.status(404).json({ error: 'Playthrough not found' }); return; }
      if ((playthrough as Record<string, unknown>).userId?.toString() !== userId) { res.status(403).json({ error: 'Forbidden' }); return; }

      const language: string = String(settings.language || 'en');

      // Build (or reuse a short-lived cached) WorldSnapshot so the combat
      // narrator has full, grounded context without rebuilding it every round.
      const snapshotKey = combat.playthroughId.toString();
      const chapterKey = combat.chapterId.toString();
      let snapshot = getCachedSnapshot(snapshotKey, chapterKey);
      if (!snapshot) {
        snapshot = await buildWorldSnapshot({
          playthroughId: snapshotKey,
          playerChoice: '',
          language,
        });
        setCachedSnapshot(snapshotKey, chapterKey, snapshot);
      }

      // Load the current chapter's prose so the narrator understands where the
      // fight broke out (combat begins at the end of this chapter).
      const currentChapter = await Chapter.findById(combat.chapterId)
        .select('content')
        .lean();
      const currentChapterContent =
        currentChapter && typeof currentChapter.content === 'string'
          ? currentChapter.content
          : undefined;

      const result = await resolveCombatAction(
        combatId,
        action,
        userId,
        writerHandle.model,
        language,
        snapshot,
        currentChapterContent,
        writerHandle.providerOptions,
      );

      res.json({
        success: true,
        narrative: result.narrative,
        combat: result.encounter,
        stateChanges: result.stateChanges,
      });
    } catch (err: unknown) {
      // Distinguish expected client/conflict conditions from genuine 500s.
      const message = err instanceof Error ? err.message : 'Combat action failed';
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: 'Invalid combat output', details: err.issues });
        return;
      }
      if (message === 'Combat not found' || message === 'Playthrough not found') {
        res.status(404).json({ error: message });
        return;
      }
      if (message === 'Combat is not active' || message === 'Combat has already ended') {
        res.status(409).json({ error: message });
        return;
      }
      if (message === 'Combat was modified by another action. Please try again.') {
        res.status(409).json({ error: message });
        return;
      }
      console.error('Combat action error:', err);
      res.status(500).json({ error: message });
    }
  }
);

export default router;
