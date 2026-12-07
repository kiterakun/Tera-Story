import { tool } from 'ai';
import { z } from 'zod';
import { Arc } from '../models/Arc';
import { Chapter } from '../models/Chapter';
import { summarizeArcOutput, validateToolOutput } from './schemas';

/**
 * Close the CURRENT arc and open the next one. The arc identity comes from
 * the tool params (the orchestrator's active arc for this playthrough) —
 * the model never supplies an arcId it cannot know. Scoped to the
 * playthrough and guarded by status:'active' so a double-call cannot
 * complete an already-closed arc or touch another playthrough's arc.
 */
export function makeSummarizeArcTool(params: { playthroughId: string; arcId: string }) {
  return tool({
    description:
      'Summarize the current arc and mark it complete when the story arc concludes. Opens the next arc automatically.',
    inputSchema: z.object({
      summary: z
        .string()
        .describe('A concise summary of what happened in this arc'),
    }),
    execute: async ({ summary }) => {
      // Refuse to close an arc with no chapters (e.g. a retry after attempt 1
      // already summarized and opened a fresh arc): closing the empty new arc
      // would strand the current chapter in yet another arc.
      const chapterCount = await Chapter.countDocuments({ arcId: params.arcId });
      if (chapterCount === 0) {
        return validateToolOutput(
          { summarized: false, error: 'Current arc has no chapters yet — it was just opened (already summarized this chapter?).' },
          summarizeArcOutput,
          'summarizeArc',
        );
      }

      const completed = await Arc.findOneAndUpdate(
        { _id: params.arcId, playthroughId: params.playthroughId, status: 'active' },
        { $set: { summary, status: 'completed' } },
        { returnDocument: 'after' },
      );

      if (!completed) {
        return validateToolOutput(
          { summarized: false, error: 'Current arc is not active (already completed?)' },
          summarizeArcOutput,
          'summarizeArc',
        );
      }

      let newArcId: string | undefined;
      try {
        const newArc = await Arc.create({
          playthroughId: params.playthroughId,
          arcIndex: completed.arcIndex + 1,
          title: `Arc ${completed.arcIndex + 2}`,
          status: 'active',
        });
        newArcId = newArc._id.toString();
      } catch {
        // Duplicate arcIndex (concurrent completion already opened the next
        // arc) — the new arc exists; report success without an id.
        newArcId = undefined;
      }

      return validateToolOutput(
        { summarized: true, arcId: completed._id.toString(), ...(newArcId ? { newArcId } : {}) },
        summarizeArcOutput,
        'summarizeArc',
      );
    },
  });
}
