import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { updateStat } from '../services/characterService';
import { updateStatsOutput, validateToolOutput } from './schemas';

export function makeUpdateStatsTool(playthroughId: string, userId: string) {
  return tool({
    description: 'Update character statistics after story events. For pool type stats (HP, MP, etc.), you can also update maxV to change this character\'s CURRENT maximum/cap. The template `max` is a hard ceiling distinct from `maxV` — only change `maxV` when the narrative permanently changes the cap. For object type stats, use dot notation (e.g., "equipment.weapon").',
    inputSchema: z.object({
      characterName: z.string().describe('Name of the character to update'),
      updates: z
        .array(
          z.object({
            key: z.string().describe('The stat key to update (supports dot notation for nested object stats, e.g. "equipment.weapon")'),
            value: z
              .union([z.string(), z.number()])
              .describe('The new value for the stat'),
            maxV: z
              .number()
              .optional()
              .describe('New CURRENT maximum/cap for this character (only for pool type stats like HP, MP). Must stay within the template hard ceiling [min, max] — do not set it to the template max by default; only when the narrative permanently changes the cap'),
          })
        )
        .describe('Array of stat updates to apply'),
    }),
    execute: async ({ characterName, updates }) => {
      if (!updates || updates.length === 0) {
        return validateToolOutput({ updated: false, error: 'No stat updates provided' }, updateStatsOutput, 'updateStats');
      }
      const character = await Character.findOne({
        playthroughId,
        name: characterName,
      }).lean();

      if (!character) {
        return validateToolOutput({ updated: false, error: `Character "${characterName}" not found` }, updateStatsOutput, 'updateStats');
      }

      const characterId = character._id.toString();

      const errors: string[] = [];
      for (const { key, value, maxV } of updates) {
        try {
          await updateStat(characterId, key, value, userId, playthroughId, maxV);
        } catch (err) {
          // Surface the failure in the tool result (with follow-up steps the
          // model can correct the key/value) instead of silently pretending
          // the update succeeded.
          errors.push(`${key}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      if (errors.length > 0 && errors.length === updates.length) {
        return validateToolOutput(
          { updated: false, error: `All stat updates failed — ${errors.join('; ')}` },
          updateStatsOutput,
          'updateStats',
        );
      }

      return validateToolOutput(
        errors.length > 0 ? { updated: true, errors } : { updated: true },
        updateStatsOutput,
        'updateStats',
      );
    },
  });
}
