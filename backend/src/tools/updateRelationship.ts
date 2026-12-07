import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { Relationship } from '../models/Relationship';
import { checkAchievements } from '../services/achievementService';
import { updateRelationshipOutput, validateToolOutput } from './schemas';

export function makeUpdateRelationshipTool(playthroughId: string, userId?: string) {
  return tool({
    description:
      'Create or update a relationship between two characters. Intensity is SIGNED: -100 (deep hatred) … 0 (neutral) … +100 (absolute devotion). Keep type and sign consistent (enemy/rival negative; ally/romantic/family positive). Include a short reason capturing the emotional shift — it is stored and shown to later chapters.',
    inputSchema: z.object({
      characterAName: z.string().describe('Name of the first character'),
      characterBName: z.string().describe('Name of the second character'),
      type: z
        .enum(['ally', 'enemy', 'romantic', 'mentor', 'rival', 'neutral', 'family'])
        .describe('The type of relationship'),
      intensity: z
        .number()
        .min(-100)
        .max(100)
        .describe('Signed intensity from -100 (deep hatred) to +100 (absolute devotion). 0 = neutral.'),
      reason: z
        .string()
        .optional()
        .describe('Brief narrative reason for this state (e.g. "saved her life at the bridge") — persisted for later context'),
    }),
    execute: async ({ characterAName, characterBName, type, intensity, reason }) => {
      // Resolve character IDs
      const [charA, charB] = await Promise.all([
        Character.findOne({ playthroughId, name: characterAName }).lean(),
        Character.findOne({ playthroughId, name: characterBName }).lean(),
      ]);

      if (!charA) return validateToolOutput({ updated: false, error: `Character "${characterAName}" not found` }, updateRelationshipOutput, 'updateRelationship');
      if (!charB) return validateToolOutput({ updated: false, error: `Character "${characterBName}" not found` }, updateRelationshipOutput, 'updateRelationship');

      // Ensure consistent ordering (smaller ID first) to prevent A-B / B-A duplicates
      const [idA, idB] = [charA._id.toString(), charB._id.toString()].sort();

      // A character cannot have a relationship with itself — reject it
      // instead of persisting a meaningless self-loop row.
      if (idA === idB) {
        return validateToolOutput(
          { updated: false, error: `Cannot create a relationship of "${characterAName}" with itself` },
          updateRelationshipOutput,
          'updateRelationship',
        );
      }

      const previous = await Relationship.findOne({ playthroughId, characterA: idA, characterB: idB })
        .select('intensity')
        .lean();

      // Type × sign consistency: contradictory pairs ("ally at -80") read as
      // nonsense to every later prompt. Small magnitudes are tolerated (a
      // rival at +10 grudging respect), clear contradictions are rejected.
      const clamped = Math.max(-100, Math.min(100, intensity));
      if ((type === 'enemy' || type === 'rival') && clamped > 20) {
        return validateToolOutput(
          { updated: false, error: `Type "${type}" with intensity ${clamped} is contradictory — use a negative intensity for hostile relationships.` },
          updateRelationshipOutput,
          'updateRelationship',
        );
      }
      if ((type === 'ally' || type === 'romantic' || type === 'family') && clamped < -20) {
        return validateToolOutput(
          { updated: false, error: `Type "${type}" with intensity ${clamped} is contradictory — use a positive intensity, or type enemy/rival for hostility.` },
          updateRelationshipOutput,
          'updateRelationship',
        );
      }

      await Relationship.findOneAndUpdate(
        { playthroughId, characterA: idA, characterB: idB },
        {
          type,
          intensity: clamped,
          ...(reason?.trim() ? { lastReason: reason.trim().slice(0, 300) } : {}),
        },
        { upsert: true, returnDocument: 'after' }
      );

      // A relationship flipping from positive to hostile is a betrayal.
      if (userId && previous && previous.intensity > 0 && intensity < 0) {
        try {
          await checkAchievements(userId, {
            type: 'scene_completed',
            data: { condition: 'betrayed_ally', playthroughId },
          });
        } catch (achErr) {
          console.error('Failed betrayed_ally achievement hook:', achErr);
        }
      }

      return validateToolOutput({ updated: true, characterA: characterAName, characterB: characterBName, type, intensity }, updateRelationshipOutput, 'updateRelationship');
    },
  });
}
