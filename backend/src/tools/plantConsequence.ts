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
        .min(1)
        .max(20)
        .default(3)
        .describe('Minimum number of chapters before this consequence can activate (1-20, default 3)'),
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

      // Idempotency: return existing seed if one with the same description already exists for this chapter
      const existing = await ConsequenceSeed.findOne({ playthroughId, triggerChapterId: chapterId, description }).lean();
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

      seed.activated = true;
      seed.activatedInChapterId = new mongoose.Types.ObjectId(chapterId);
      await seed.save();

      return validateToolOutput({ activated: true, description: seed.description, impact: seed.impact }, activateConsequenceOutput, 'activateConsequence');
    },
  });
}
