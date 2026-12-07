import mongoose from 'mongoose';
import { tool } from 'ai';
import { z } from 'zod';
import { ConsequenceSeed } from '../models/ConsequenceSeed';
import { Chapter } from '../models/Chapter';
import { plantConsequenceOutput, activateConsequenceOutput, validateToolOutput } from './schemas';

export function makePlantConsequenceTool(playthroughId: string, chapterId: string) {
  return tool({
    description:
      'Plant a consequence seed — a story event whose effects will surface later (3-10 chapters in the future). Use for: sparing an enemy, making a promise, acquiring a cursed item, offending a powerful figure, etc. The AI will be reminded of mature seeds in future chapters.',
    inputSchema: z.object({
      description: z
        .string()
        .describe('What happened and what the future consequence should be. Be specific. E.g. "Player spared the assassin Kael — Kael may return to help or betray later"'),
      minChapterDelay: z
        .number()
        .min(3)
        .max(10)
        .default(3)
        .describe('Minimum number of chapters before this consequence can activate (3-10, default 3)'),
      impact: z
        .enum(['minor', 'major', 'critical'])
        .describe('How significant the consequence will be when it activates'),
      tags: z
        .array(z.string())
        .describe('Tags for categorization, e.g. ["mercy", "assassin", "debt"]'),
    }),
    execute: async ({ description, minChapterDelay, impact, tags }) => {
      // Get current chapter index
      const chapter = await Chapter.findById(chapterId).lean();
      if (!chapter) return validateToolOutput({ planted: false, error: 'Chapter not found' }, plantConsequenceOutput, 'plantConsequence');

      // Idempotency: return existing seed if this chapter already planted an
      // equivalent one. Exact-text match alone misses paraphrases, which then
      // mature as duplicates — compare normalised descriptions too.
      const normalizeDesc = (s: string) =>
        s.toLowerCase().replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, ' ').trim().replace(/\s+/g, ' ');
      const normalizedNew = normalizeDesc(description);
      const chapterSeeds = await ConsequenceSeed.find({ playthroughId, triggerChapterId: chapterId })
        .select('description minChapterDelay impact')
        .lean();
      const existing = chapterSeeds.find(
        (s) => s.description === description || normalizeDesc(s.description) === normalizedNew,
      );
      if (existing) {
        return validateToolOutput({ planted: true, description: existing.description, minChapterDelay: existing.minChapterDelay, impact: existing.impact }, plantConsequenceOutput, 'plantConsequence');
      }

      await ConsequenceSeed.create({
        playthroughId,
        triggerChapterId: chapterId,
        triggerChapterIndex: chapter.chapterIndex,
        description,
        minChapterDelay,
        impact,
        tags,
      });

      return validateToolOutput({ planted: true, description, minChapterDelay, impact }, plantConsequenceOutput, 'plantConsequence');
    },
  });
}

export function makeActivateConsequenceTool(playthroughId: string, chapterId: string) {
  return tool({
    description:
      'Mark a consequence seed as activated — call this when you incorporate a mature consequence into the current chapter.',
    inputSchema: z.object({
      consequenceId: z
        .string()
        .optional()
        .describe('The seed id from the MATURE CONSEQUENCES list — preferred, exact match'),
      consequenceDescription: z
        .string()
        .optional()
        .describe('Fallback: description prefix to match when no id is available'),
    }),
    execute: async ({ consequenceId, consequenceDescription }) => {
      if (!consequenceId && !consequenceDescription) {
        return validateToolOutput(
          { activated: false, error: 'consequenceId or consequenceDescription is required' },
          activateConsequenceOutput,
          'activateConsequence',
        );
      }
      let seed = null;
      if (consequenceId && mongoose.isValidObjectId(consequenceId)) {
        seed = await ConsequenceSeed.findOne({ _id: consequenceId, playthroughId, activated: false });
      }
      if (!seed && consequenceDescription) {
        // Escape user text before using it as a regex — descriptions routinely
        // contain brackets/plus signs that would break or skew the match.
        const escaped = consequenceDescription.slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        seed = await ConsequenceSeed.findOne({
          playthroughId,
          activated: false,
          description: { $regex: escaped, $options: 'i' },
        }).sort({ triggerChapterIndex: 1 });
      }

      if (!seed) return validateToolOutput({ activated: false, error: 'Consequence seed not found or already activated' }, activateConsequenceOutput, 'activateConsequence');

      // Maturity window (same formula the snapshot uses to surface seeds):
      // too early = the delay has not elapsed; too late = the window expired
      // and the seed no longer belongs in the story's active threads.
      const completedCount = await Chapter.countDocuments({ playthroughId, status: 'completed' });
      const dueAt = seed.triggerChapterIndex + seed.minChapterDelay;
      const MATURE_WINDOW = 10;
      if (completedCount < dueAt) {
        return validateToolOutput(
          { activated: false, error: `Consequence is not mature yet (due around chapter ${dueAt + 1}); current chapter is ${completedCount + 1}.` },
          activateConsequenceOutput,
          'activateConsequence',
        );
      }
      if (completedCount > dueAt + MATURE_WINDOW) {
        return validateToolOutput(
          { activated: false, error: 'Consequence window has expired without activation.' },
          activateConsequenceOutput,
          'activateConsequence',
        );
      }

      seed.activated = true;
      seed.activatedInChapterId = new mongoose.Types.ObjectId(chapterId);
      await seed.save();

      return validateToolOutput({ activated: true, description: seed.description, impact: seed.impact }, activateConsequenceOutput, 'activateConsequence');
    },
  });
}
