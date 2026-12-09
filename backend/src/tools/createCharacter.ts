import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { World } from '../models/World';
import { buildSubsetStatsFromRecord } from '../services/characterService';
import { queueImageGeneration } from '../services/imageService';
import { createCharacterOutput, movementPatchSchema, validateToolOutput } from './schemas';
import { parseMovement } from '../utils/movement';
import { validateEntityStats } from '../utils/entityStats';
import { findNormalizedDuplicate, hasMarkupEvidence } from './markupEvidence';

/** Hard per-chapter creation ceiling (a ceiling, not a quota — most chapters
 *  should register 0–1 new characters). */
export const MAX_NEW_CHARACTERS_PER_CHAPTER = 3;

/** Pool value the AI may send: a bare number (fresh entity at full strength —
 *  v and maxV both become that number, clamped to the template ceiling) or
 *  `{ value, maxV }` for an entity entering already wounded/depleted. */
const aiStatValueSchema = z.union([
  z.string(),
  z.number(),
  z.object({ value: z.union([z.string(), z.number()]), maxV: z.number().optional() }),
]);

export function makeCreateCharacterTool(
  playthroughId: string,
  worldId: string,
  userId: string,
  chapterId?: string,
  chapterText?: string,
) {
  return tool({
    description: 'Create a new NPC character in the story world. GATES: the prose MUST contain a [[char:Name]] markup token for this character, you MUST justify whyItMatters, and at most 3 new characters may be created per chapter — most chapters should create NONE (reuse existing cast). significance: "key" = recurring/distinctive character central to upcoming plot (gets a portrait); "supporting" = real but lesser role (no portrait cost). dynamicStats is a SUBSET: send ONLY the stats this character genuinely needs (keys from RESOURCE TEMPLATES, dot notation for object children like "equipment.weapon"); stats you omit simply do not exist on this character — nothing is filled in for you. For pool stats send a bare number for a fresh, uninjured character (current = cap = that number) or { value, maxV } when entering already hurt. Provide background, personality, goals, and appearance as CONCISE, factual values (a short phrase or one sentence each) — do NOT write long storytelling prose.',
    inputSchema: z.object({
      name: z.string().describe('The character name — must match a [[char:Name]] markup token in the chapter prose'),
      description: z.string().describe('A brief description of the character'),
      role: z.enum(['npc']).describe('Character role — always npc for tool-created characters'),
      significance: z.enum(['key', 'supporting']).describe('key = recurring/distinctive, central to upcoming plot (portrait generated); supporting = genuine but lesser role (no portrait)'),
      whyItMatters: z.string().min(12).describe('Short justification: why must this character be REGISTERED as a story entity (recurring role, plot impact, bonds), not merely mentioned in prose?'),
      dynamicStats: z.record(z.string(), aiStatValueSchema).optional().describe(
        'OPTIONAL SUBSET of stat keys -> values. Only the keys you send are stored on this NPC; omit stats the character does not need. E.g. { "Sinh lực": 30, "Chức danh": "Thương nhân", "equipment.weapon": "Nỏ nhẹ" } or, for a wounded entrant, { "Sinh lực": { "value": 12, "maxV": 30 } }. Enum stats must pick exactly one of their listed options; numbers must respect min/max. Unknown/invalid keys are dropped with a warning.'
      ),
      background: z.string().optional().describe('Backstory and origin of the character'),
      personality: z.string().optional().describe('Personality traits and behavioral patterns'),
      goals: z.string().optional().describe('Motivations and objectives'),
      appearance: z.string().optional().describe('Physical description and notable features'),
      movement: movementPatchSchema.optional().describe('How this character travels (mode/range/unit). Omit for the default foot/10km. Set flight/teleport/portal only when the story justifies it — this gates which map nodes they can reach.'),
    }),
    execute: async ({ name, description, role, significance, dynamicStats: aiStats, background, personality, goals, appearance, movement }) => {
      // Gate 1 — markup evidence: only prose-marked significant characters register.
      if (chapterText !== undefined && !hasMarkupEvidence(chapterText, 'char', name)) {
        return validateToolOutput(
          { error: `Rejected: no [[char:${name}]] markup token in the chapter prose. Only marked, story-significant characters are registered — leave unmarked figures in the prose.` },
          createCharacterOutput,
          'createCharacter',
        );
      }

      // Gate 2 — normalized duplicate (diacritic/case variants count as the
      // same person): return the existing record instead of recreating.
      const candidates = await Character.find({ playthroughId }).select('name status').lean();
      const duplicate = findNormalizedDuplicate(candidates, name);
      if (duplicate) {
        return validateToolOutput(
          {
            characterId: duplicate._id.toString(),
            name: duplicate.name,
            status: duplicate.status,
          },
          createCharacterOutput,
          'createCharacter',
        );
      }

      // Gate 3 — per-chapter budget (ceiling, not a quota).
      if (chapterId) {
        const createdThisChapter = await Character.countDocuments({ playthroughId, createdInChapterId: chapterId });
        if (createdThisChapter >= MAX_NEW_CHARACTERS_PER_CHAPTER) {
          return validateToolOutput(
            { error: `Rejected: already created ${createdThisChapter} new characters this chapter (max ${MAX_NEW_CHARACTERS_PER_CHAPTER}). Reuse existing characters instead.` },
            createCharacterOutput,
            'createCharacter',
          );
        }
      }

      // SUBSET build: the sheet carries only what the AI sent (validated and
      // clamped against the world templates). No template defaults are filled
      // in — an NPC never inherits HP/MP it did not ask for.
      const world = await World.findById(worldId).select('resourceTemplates').lean();
      const { stats, warnings } = buildSubsetStatsFromRecord(
        (world?.resourceTemplates ?? []) as never,
        (aiStats ?? null) as Record<string, unknown> | null,
      );
      validateEntityStats(stats, 'character', name);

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
        significance,
        playthroughId,
        worldId,
        userId,
        dynamicStats: stats,
        background: background || '',
        personality: personality || '',
        goals: goals || '',
        appearance: appearance || '',
        ...(parsedMovement ? { movement: parsedMovement } : {}),
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // Fire-and-forget image generation — key characters only; supporting
      // characters register without portrait spend (manual regenerate stays
      // available in the UI). Compose description + appearance so the
      // portrait uses the physical details, not just the brief description.
      if (significance === 'key') {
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
      }
      return validateToolOutput(
        { characterId: character._id.toString(), name, ...(warnings.length > 0 ? { warnings } : {}) },
        createCharacterOutput,
        'createCharacter',
      );
    },
  });
}
