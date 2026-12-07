import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Arc } from '../models/Arc';
import { Chapter } from '../models/Chapter';
import { Character } from '../models/Character';
import { Item } from '../models/Item';
import { SpecialItem } from '../models/SpecialItem';
import { Organization } from '../models/Organization';
import { MapNode } from '../models/MapNode';
import { ChapterGenerationState } from '../models/ChapterGenerationState';
import { verifyPlaythroughOwnership } from '../utils/ownership';

const router = Router();

// GET /api/playthroughs/:playthroughId/arcs — list arcs in playthrough with chapter counts
router.get(
  '/playthroughs/:playthroughId/arcs',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { playthroughId } = req.params;

      const ownership = await verifyPlaythroughOwnership(playthroughId, userId);
      if (!ownership.ok) {
        res.status(ownership.reason === 'not_found' ? 404 : 403).json({ error: ownership.reason === 'not_found' ? 'Playthrough not found' : 'Forbidden' });
        return;
      }

      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
      const skip = (page - 1) * limit;
      const filter = { playthroughId };

      const [arcs, total] = await Promise.all([
        Arc.find(filter).sort({ arcIndex: 1 }).skip(skip).limit(limit).lean(),
        Arc.countDocuments(filter),
      ]);

      // Get chapter counts per arc (only for current page)
      const arcIds = arcs.map((a) => a._id);
      const chapterCounts = await Chapter.aggregate([
        { $match: { arcId: { $in: arcIds } } },
        { $group: { _id: '$arcId', count: { $sum: 1 } } },
      ]);

      const countMap = new Map(
        chapterCounts.map((c: { _id: mongoose.Types.ObjectId; count: number }) => [
          c._id.toString(),
          c.count,
        ])
      );

      const arcsWithCounts = arcs.map((arc) => ({
        ...arc,
        chapterCount: countMap.get(arc._id.toString()) || 0,
      }));

      res.json({ arcs: arcsWithCounts, total, page, limit, totalPages: Math.ceil(total / limit) });
    } catch (err) {
      console.error('List arcs error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// GET /api/arcs/:arcId/chapters — list chapters in arc ordered by chapterIndex
router.get(
  '/arcs/:arcId/chapters',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { arcId } = req.params;

      // Verify arc exists
      const arc = await Arc.findById(arcId).lean();

      if (!arc) {
        res.status(404).json({ error: 'Arc not found' });
        return;
      }

      // Ownership: the arc's playthrough must belong to the caller.
      const ownership = await verifyPlaythroughOwnership(arc.playthroughId.toString(), userId);
      if (!ownership.ok) {
        res.status(ownership.reason === 'not_found' ? 404 : 403).json({ error: ownership.reason === 'not_found' ? 'Playthrough not found' : 'Forbidden' });
        return;
      }

      const page = Math.max(1, parseInt(req.query.page as string) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
      const skip = (page - 1) * limit;
      const filter = { arcId };

      const [chapters, total] = await Promise.all([
        Chapter.find(filter).sort({ chapterIndex: 1 }).skip(skip).limit(limit).lean(),
        Chapter.countDocuments(filter),
      ]);

      res.json({ chapters, total, page, limit, totalPages: Math.ceil(total / limit) });
    } catch (err) {
      console.error('List chapters error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// GET /api/chapters/:id — get single chapter detail
router.get(
  '/chapters/:id',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const { id } = req.params;

      const chapter = await Chapter.findById(id).lean();

      if (!chapter) {
        res.status(404).json({ error: 'Chapter not found' });
        return;
      }

      // Ownership: the chapter's playthrough must belong to the caller.
      const ownership = await verifyPlaythroughOwnership(chapter.playthroughId.toString(), userId);
      if (!ownership.ok) {
        res.status(ownership.reason === 'not_found' ? 404 : 403).json({ error: ownership.reason === 'not_found' ? 'Playthrough not found' : 'Forbidden' });
        return;
      }

      res.json({ chapter });
    } catch (err) {
      console.error('Get chapter error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

// GET /api/playthroughs/:playthroughId/chapters/:chapterId/changes
// Summarizes what the chapter introduced/changed vs. the previous chapter:
// new characters, items, special items, organizations, and travel (the
// destination the player moved to, derived from the chosen choice's travelTo).
router.get(
  '/playthroughs/:playthroughId/chapters/:chapterId/changes',
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const userId = req.user!.id;
      const playthroughId = req.params.playthroughId;
      const chapterId = String(req.params.chapterId ?? '');

      if (!mongoose.Types.ObjectId.isValid(chapterId)) {
        res.status(400).json({ error: 'Invalid chapterId' });
        return;
      }

      const ownership = await verifyPlaythroughOwnership(playthroughId, userId);
      if (!ownership.ok) {
        res.status(ownership.reason === 'not_found' ? 404 : 403).json({ error: ownership.reason === 'not_found' ? 'Playthrough not found' : 'Forbidden' });
        return;
      }

      const chapter = await Chapter.findOne({ _id: chapterId, playthroughId }).lean();
      if (!chapter) {
        res.status(404).json({ error: 'Chapter not found' });
        return;
      }

      const [newCharacters, newItems, newSpecialItems, newOrganizations] = await Promise.all([
        Character.find({ playthroughId, createdInChapterId: chapterId })
          .select('name description role')
          .lean(),
        Item.find({ playthroughId, createdInChapterId: chapterId })
          .select('name description rarity')
          .lean(),
        SpecialItem.find({ playthroughId, createdInChapterId: chapterId })
          .select('name description category rarity')
          .lean(),
        Organization.find({ playthroughId, createdInChapterId: chapterId })
          .select('name type description')
          .lean(),
      ]);

      // Travel mirrors the orchestrator: the choice that opened THIS chapter
      // was made at the end of the PREVIOUS completed chapter. Structured
      // fields on the generation state win; otherwise match by text there.
      // (Matching this chapter's own choices — the choices offered at its
      // end — made the Travel row permanently empty.)
      let travel: { to: string; toId: string } | null = null;
      const genState = await ChapterGenerationState.findOne({ chapterId })
        .select('chosenTravelTo')
        .lean();
      let travelTo = genState?.chosenTravelTo;
      if (!travelTo && chapter.playerChoice) {
        const prevChapter = await Chapter.findOne({
          playthroughId,
          chapterIndex: { $lt: chapter.chapterIndex },
          status: 'completed',
        })
          .sort({ chapterIndex: -1 })
          .select('choices')
          .lean();
        const selectedChoice = prevChapter?.choices?.find(
          (c: { text: string; travelTo?: string }) => c.text === chapter.playerChoice,
        );
        travelTo = selectedChoice?.travelTo;
      }
      if (travelTo && typeof travelTo === 'string') {
        const loc = await MapNode.findById(travelTo).select('name').lean();
        travel = { to: loc?.name ?? 'New Destination', toId: travelTo };
      }

      res.json({
        chapterIndex: chapter.chapterIndex,
        playerChoice: chapter.playerChoice ?? '',
        newCharacters,
        newItems,
        newSpecialItems,
        newOrganizations,
        travel,
      });
    } catch (err) {
      console.error('Get chapter changes error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

export default router;
