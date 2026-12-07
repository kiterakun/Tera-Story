import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { World } from '../models/World';
import { initializeDynamicStats } from '../services/characterService';
import { queueImageGeneration } from '../services/imageService';
import { createCharacterOutput, movementPatchSchema, validateToolOutput } from './schemas';
import { parseMovement } from '../utils/movement';
import { mergeAiStatsWithTemplates } from '../utils/statMerge';
import { validateEntityStats } from '../utils/entityStats';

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
      // Existing character in ANY status counts (injured/dead/missing too) —
      // recreating one used to fall through to create and throw on the
      // partial-unique index instead of returning the record.
      const existingCharacter = await Character.findOne({
        playthroughId,
        name,
      }).lean();
      if (existingCharacter) {
        return validateToolOutput({
          characterId: existingCharacter._id.toString(),
          name,
          status: existingCharacter.status,
        }, createCharacterOutput, 'createCharacter');
      }

      // Get default stats from world templates
      const defaultStats = await initializeDynamicStats(worldId);

      // Merge AI-provided values with defaults (dot-notation object children,
      // template-clamped ranges; unknown keys reported back as warnings).
      let warnings: string[] = [];
      if (aiStats && Object.keys(aiStats).length > 0) {
        const world = await World.findById(worldId).select('resourceTemplates').lean();
        warnings = mergeAiStatsWithTemplates(
          defaultStats,
          (world?.resourceTemplates ?? []) as Array<{ key: string; type: string }>,
          aiStats,
        ).warnings;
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

      // Fire-and-forget image generation. Compose description + appearance
      // (mirrors updateCharacter) so the portrait uses the physical details
      // the tool is asked to provide, not just the brief description.
      const imageDescription = [description, appearance]
        .filter(Boolean)
        .join(' ')
        .trim() || 'A character in the story';
      queueImageGeneration(
        { name, description: imageDescription },
        'character',
        character._id.toString(),
        worldId,
        userId
      );
      return validateToolOutput(
        { characterId: character._id.toString(), name, ...(warnings.length > 0 ? { warnings } : {}) },
        createCharacterOutput,
        'createCharacter',
      );
    },
  });
}
