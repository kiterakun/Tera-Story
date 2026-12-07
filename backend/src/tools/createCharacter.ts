import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { initializeDynamicStats } from '../services/characterService';
import { queueImageGeneration } from '../services/imageService';
import { createCharacterOutput, movementPatchSchema, validateToolOutput } from './schemas';
import { parseMovement } from '../utils/movement';
import { validateEntityStats } from '../utils/entityStats';
import type { IDynamicStat } from '../types/character.types';

/**
 * Recursively merge AI-provided values into dynamicStats, including object children.
 */
function mergeAiStats(stats: IDynamicStat[], aiStats: Record<string, string | number>): void {
  for (const stat of stats) {
    if (stat.t === 'object' && stat.children) {
      // Recursively merge children
      mergeAiStats(stat.children, aiStats);
      continue;
    }

    if (aiStats[stat.k] !== undefined) {
      const aiValue = aiStats[stat.k];

      if (stat.t === 'number' || stat.t === 'progress') {
        const numVal = typeof aiValue === 'string' ? Number(aiValue) : aiValue;
        if (typeof numVal === 'number' && !isNaN(numVal)) {
          stat.v = numVal;
        }
      } else if (stat.t === 'pool') {
        const numVal = typeof aiValue === 'string' ? Number(aiValue) : aiValue;
        if (typeof numVal === 'number' && !isNaN(numVal)) {
          stat.v = numVal;
          if (stat.maxV !== undefined && stat.v > stat.maxV) {
            stat.v = stat.maxV;
          }
        }
      } else if (stat.t === 'text' || stat.t === 'enum') {
        stat.v = String(aiValue);
      } else {
        stat.v = aiValue as string | number;
      }
    }
  }
}

export function makeCreateCharacterTool(
  playthroughId: string,
  worldId: string,
  userId: string,
  chapterId?: string
) {
  return tool({
    description: 'Create a new NPC character in the story world. You MUST provide dynamicStats with meaningful values based on the character role, strength, and story context. For object type stats, provide nested values as flat keys (e.g., "equipment.weapon": "Sword"). Provide background, personality, goals, and appearance as CONCISE, factual values (a short phrase or one sentence each) — do NOT write long storytelling prose.',
    inputSchema: z.object({
      name: z.string().describe('The character name'),
      description: z.string().describe('A brief description of the character'),
      role: z.enum(['npc']).describe('Character role — always npc for tool-created characters'),
      dynamicStats: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe(
        'An object mapping stat keys (from resource templates) to values. E.g. { "HP": 80, "MP": 50, "Strength": 65, "equipment.weapon": "Iron Sword" }. For object type stats, use dot notation for nested children. Values must respect the stat type and min/max constraints. For pool stats, the value is the CURRENT value; its current maximum starts at the template defaultValue (the template max is only a hard ceiling, not the starting cap).'
      ),
      background: z.string().optional().describe('Backstory and origin of the character'),
      personality: z.string().optional().describe('Personality traits and behavioral patterns'),
      goals: z.string().optional().describe('Motivations and objectives'),
      appearance: z.string().optional().describe('Physical description and notable features'),
      movement: movementPatchSchema.optional().describe('How this character travels (mode/range/unit). Omit for the default foot/10km. Set flight/teleport/portal only when the story justifies it — this gates which map nodes they can reach.'),
    }),
    execute: async ({ name, description, role, dynamicStats: aiStats, background, personality, goals, appearance, movement }) => {
      const existingCharacter = await Character.findOne({
        playthroughId,
        name,
        status: 'active',
        archivedAt: null,
      }).lean();
      if (existingCharacter) {
        return validateToolOutput({
          characterId: existingCharacter._id.toString(),
          name,
        }, createCharacterOutput, 'createCharacter');
      }

      // Get default stats from world templates
      const defaultStats = await initializeDynamicStats(worldId);

      // Merge AI-provided values with defaults (handles object type recursively)
      if (aiStats && Object.keys(aiStats).length > 0) {
        mergeAiStats(defaultStats, aiStats);
      }
      validateEntityStats(defaultStats, 'character', name);

      let parsedMovement: import('../types/character.types').IMovement | undefined;
      if (movement !== undefined) {
        const parsed = parseMovement(movement);
        if (!parsed.ok) {
          return validateToolOutput({ error: parsed.error }, createCharacterOutput, 'createCharacter');
        }
        parsedMovement = parsed.value;
      }

      const character = await Character.create({
        name,
        description,
        role,
        playthroughId,
        worldId,
        userId,
        dynamicStats: defaultStats,
        background: background || '',
        personality: personality || '',
        goals: goals || '',
        appearance: appearance || '',
        ...(parsedMovement ? { movement: parsedMovement } : {}),
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // Fire-and-forget image generation
      queueImageGeneration(
        { name, description },
        'character',
        character._id.toString(),
        worldId,
        userId
      );
      return validateToolOutput({ characterId: character._id.toString(), name }, createCharacterOutput, 'createCharacter');
    },
  });
}
