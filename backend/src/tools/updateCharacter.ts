import { tool } from 'ai';
import { z } from 'zod';
import { Character } from '../models/Character';
import { queueImageGeneration } from '../services/imageService';
import { movementPatchSchema, updateCharacterOutput, validateToolOutput } from './schemas';
import { parseMovement } from '../utils/movement';

/**
 * Comprehensive character profile update for the writer agent (Pass 2).
 *
 * Unlike `updateStats` (numeric dynamicStats only), this tool edits the
 * narrative profile of ANY character — including the protagonist — so the
 * character can grow with the story: level-ups that change bearing, a
 * mysterious figure being revealed, a shift in personality or goals, a new
 * look, etc. It can also regenerate the character portrait when the
 * appearance/description meaningfully changes.
 */
export function makeUpdateCharacterTool(
  playthroughId: string,
  worldId: string,
  userId: string,
) {
  return tool({
    description:
      'Update a character profile (protagonist or NPC) as the story develops. Use this for narrative changes — description, background, personality, goals, appearance, role, status, or movement capability (e.g. gains flight, a mount, or teleportation) — and to refresh the portrait when their look changes (level-up, new demeanor, a hidden identity revealed). Keep all values CONCISE and factual (a short phrase or one sentence each), not storytelling prose. For numeric stats (HP/MP/Strength...) use updateStats instead. Only provided fields are changed.',
    inputSchema: z.object({
      characterName: z.string().describe('Current name of the character to update'),
      newName: z.string().optional().describe('Optional new name (e.g. a true identity revealed). Must be unique within the story.'),
      description: z.string().optional().describe('Updated short description / current state of the character'),
      background: z.string().optional().describe('Updated backstory or origin (use when new history is revealed)'),
      personality: z.string().optional().describe('Updated personality traits (use when the character changes)'),
      goals: z.string().optional().describe('Updated motivations and objectives'),
      appearance: z.string().optional().describe('Updated physical description, demeanor, or look'),
      role: z.enum(['protagonist', 'npc']).optional().describe('Character role — change only in rare, story-defining moments'),
      status: z
        .enum(['active', 'dead', 'injured', 'missing'])
        .optional()
        .describe('Updated status (active|dead|injured|missing)'),
      movement: movementPatchSchema
        .optional()
        .describe('Updated travel capability — use when the character gains/loses a mount, flight, teleportation or portal access. Missing fields keep their current values; range 0 = unlimited.'),
      regenerateImage: z
        .boolean()
        .optional()
        .describe('Force a new portrait. Defaults to true when appearance or description changes; set false to keep the current portrait.'),
      reason: z.string().optional().describe('Brief in-story reason for the change (for logging/context)'),
    }),
    execute: async ({
      characterName,
      newName,
      description,
      background,
      personality,
      goals,
      appearance,
      role,
      status,
      movement,
      regenerateImage,
    }) => {
      const character = await Character.findOne({
        playthroughId,
        name: characterName,
      }).lean();

      if (!character) {
        return validateToolOutput(
          { updated: false, error: `Character "${characterName}" not found` },
          updateCharacterOutput,
          'updateCharacter',
        );
      }

      const update: Record<string, unknown> = {};
      const updatedFields: string[] = [];

      // Name change (with uniqueness guard against the partial unique index).
      let finalName = character.name;
      if (newName !== undefined && newName.trim() && newName.trim() !== character.name) {
        const trimmedNewName = newName.trim();
        const conflict = await Character.findOne({
          playthroughId,
          name: trimmedNewName,
          _id: { $ne: character._id },
        }).lean();
        if (conflict) {
          return validateToolOutput(
            { updated: false, error: `Another character named "${trimmedNewName}" already exists` },
            updateCharacterOutput,
            'updateCharacter',
          );
        }
        update.name = trimmedNewName;
        finalName = trimmedNewName;
        updatedFields.push('name');
      }

      if (description !== undefined) { update.description = description; updatedFields.push('description'); }
      if (background !== undefined) { update.background = background; updatedFields.push('background'); }
      if (personality !== undefined) { update.personality = personality; updatedFields.push('personality'); }
      if (goals !== undefined) { update.goals = goals; updatedFields.push('goals'); }
      if (appearance !== undefined) { update.appearance = appearance; updatedFields.push('appearance'); }
      if (role !== undefined && role !== character.role) {
        // Protect the protagonist-first invariant: the story must always have
        // exactly one protagonist. Never demote the protagonist to an NPC
        // (that would block all future generation), and never create a second.
        if (character.role === 'protagonist' && role !== 'protagonist') {
          return validateToolOutput(
            { updated: false, error: 'The protagonist cannot be demoted to an NPC — the story requires a protagonist.' },
            updateCharacterOutput,
            'updateCharacter',
          );
        }
        if (role === 'protagonist') {
          const existingProtagonist = await Character.findOne({
            playthroughId,
            role: 'protagonist',
            _id: { $ne: character._id },
          }).lean();
          if (existingProtagonist) {
            return validateToolOutput(
              { updated: false, error: `A protagonist named "${existingProtagonist.name}" already exists` },
              updateCharacterOutput,
              'updateCharacter',
            );
          }
        }
        update.role = role;
        updatedFields.push('role');
      }
      if (status !== undefined) {
        // Same protagonist invariant as the role guard: never kill the POV anchor.
        if (character.role === 'protagonist' && status === 'dead') {
          return validateToolOutput(
            { updated: false, error: 'The protagonist cannot be marked dead — the story is told from their perspective. Use injured/missing instead.' },
            updateCharacterOutput,
            'updateCharacter',
          );
        }
        update.status = status; updatedFields.push('status');
      }
      if (movement !== undefined) {
        const parsed = parseMovement(movement, character.movement);
        if (!parsed.ok) {
          return validateToolOutput(
            { updated: false, error: parsed.error },
            updateCharacterOutput,
            'updateCharacter',
          );
        }
        update.movement = parsed.value;
        updatedFields.push('movement');
      }

      if (updatedFields.length === 0) {
        return validateToolOutput(
          { updated: false, error: 'No fields provided to update' },
          updateCharacterOutput,
          'updateCharacter',
        );
      }

      const updatedDoc = await Character.findByIdAndUpdate(character._id, { $set: update }, {
        returnDocument: 'after',
        runValidators: true,
      });

      // The pre-hook injects archivedAt:null/deletedAt:null into the filter, so
      // a character archived/deleted between the lookup and this write matches
      // nothing. Report that honestly instead of a false success.
      if (!updatedDoc) {
        return validateToolOutput(
          { updated: false, error: `Character "${characterName}" could not be updated (it may have been archived or removed)` },
          updateCharacterOutput,
          'updateCharacter',
        );
      }

      // Decide whether to refresh the portrait. Appearance/description changes
      // auto-refresh unless explicitly suppressed; otherwise only on demand.
      const lookChanged = appearance !== undefined || description !== undefined;
      const shouldRegenerate =
        regenerateImage === true || (regenerateImage !== false && lookChanged);

      if (shouldRegenerate) {
        const nextDescription = description ?? character.description;
        const nextAppearance = appearance ?? character.appearance;
        const composedDescription = [nextDescription, nextAppearance]
          .filter(Boolean)
          .join(' ')
          .trim();

        queueImageGeneration(
          {
            name: finalName,
            description: composedDescription || 'A character in the story',
          },
          'character',
          character._id.toString(),
          worldId,
          userId,
        );
      }

      return validateToolOutput(
        { updated: true, characterName: finalName, updatedFields, imageRegenerating: shouldRegenerate },
        updateCharacterOutput,
        'updateCharacter',
      );
    },
  });
}