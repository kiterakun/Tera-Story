import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { Relationship } from '../models/Relationship';
import { checkAchievements } from '../services/achievementService';
import { updateRelationshipOutput, validateToolOutput } from './schemas';

export function makeUpdateRelationshipTool(playthroughId: string, userId?: string) {
  return tool({
    description:
      'Create or update a relationship between two characters. Use when story events change how characters relate to each other (forming alliances, betrayals, romantic developments, etc.)',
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
        .describe('Intensity from -100 (deep hatred) to +100 (absolute devotion). 0 = neutral.'),
    }),
    execute: async ({ characterAName, characterBName, type, intensity }) => {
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

      await Relationship.findOneAndUpdate(
        { playthroughId, characterA: idA, characterB: idB },
        { type, intensity: Math.max(-100, Math.min(100, intensity)) },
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
