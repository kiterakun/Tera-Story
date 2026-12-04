import { tool } from 'ai';
import { z } from 'zod';
import { SpecialItem } from '../models/SpecialItem';
import { Character } from '../models/Character';
import { queueImageGeneration } from '../services/imageService';
import { updateSpecialItemOutput, validateToolOutput } from './schemas';

/**
 * Full special-item (skill / technique / ability) update for the writer agent
 * (Pass 2).
 *
 * Use when an EXISTING special item changes as the story develops: it grows
 * stronger (customFields e.g. power/rank), is sealed/lost/consumed (status),
 * passes to a new character (owner), its nature is revealed (description /
 * newName), or its rarity tier shifts.
 *
 * Idempotency: every field is SET to an absolute value (customFields are
 * shallow-merged onto the current map, never incremented), so re-running the
 * same update (e.g. on chapter resume) converges to the same state. The only
 * non-idempotent side effect is image regeneration, which is fire-and-forget
 * and matches updateCharacter / updateItem.
 *
 * Overlap note: `updateEntityStatus` also changes special-item status. Prefer
 * this tool when status is updated together with other fields; use
 * updateEntityStatus for a pure status flip. Both set an absolute status, so
 * they never conflict.
 */
export function makeUpdateSpecialItemTool(
  playthroughId: string,
  worldId: string,
  userId: string,
) {
  return tool({
    description:
      'Update an EXISTING special item (skill / technique / ability) as the story develops — description, rarity, status, owner (who learned/wields it), or customFields (e.g. power level, rank, element). Use when an ability grows stronger, is sealed/lost, or passes to a new character. Only provided fields are changed; values are CONCISE and factual. For a pure status change (sealed/lost/consumed) updateEntityStatus also works. Do NOT use this to create special items — use createSpecialItem.',
    inputSchema: z.object({
      specialItemName: z.string().describe('Current name of the special item to update'),
      newName: z
        .string()
        .optional()
        .describe('Optional new name (e.g. a technique\'s true name is revealed). Must be unique within the story.'),
      description: z.string().optional().describe('Updated short description of the special item'),
      rarity: z
        .enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])
        .optional()
        .describe('Updated rarity tier'),
      status: z
        .enum(['active', 'sealed', 'lost', 'consumed'])
        .optional()
        .describe('Updated status'),
      ownerName: z
        .string()
        .optional()
        .describe('New owner character name (who learns/wields it). Pass an empty string or "none" to clear ownership.'),
      customFields: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe('Key-value custom fields to MERGE into the existing customFields (e.g. { "Power": 90, "Rank": "A" })'),
      regenerateImage: z
        .boolean()
        .optional()
        .describe('Force a new image. Defaults to true when description or rarity changes; set false to keep the current image.'),
      reason: z.string().optional().describe('Brief in-story reason for the change (for logging)'),
    }),
    execute: async ({
      specialItemName,
      newName,
      description,
      rarity,
      status,
      ownerName,
      customFields,
      regenerateImage,
    }) => {
      const specialItem = await SpecialItem.findOne({
        playthroughId,
        name: specialItemName,
      }).lean();

      if (!specialItem) {
        return validateToolOutput(
          { updated: false, error: `Special item "${specialItemName}" not found` },
          updateSpecialItemOutput,
          'updateSpecialItem',
        );
      }

      const update: Record<string, unknown> = {};
      const updatedFields: string[] = [];
      let finalName = specialItem.name;

      // Name change (guard the partial unique index on {playthroughId, name}).
      if (newName !== undefined && newName.trim() && newName.trim() !== specialItem.name) {
        const trimmedNewName = newName.trim();
        const conflict = await SpecialItem.findOne({
          playthroughId,
          name: trimmedNewName,
          _id: { $ne: specialItem._id },
        }).lean();
        if (conflict) {
          return validateToolOutput(
            { updated: false, error: `Another special item named "${trimmedNewName}" already exists` },
            updateSpecialItemOutput,
            'updateSpecialItem',
          );
        }
        update.name = trimmedNewName;
        finalName = trimmedNewName;
        updatedFields.push('name');
      }

      if (description !== undefined) { update.description = description; updatedFields.push('description'); }
      if (rarity !== undefined) { update.rarity = rarity; updatedFields.push('rarity'); }
      if (status !== undefined) { update.status = status; updatedFields.push('status'); }

      // Ownership transfer / clear.
      if (ownerName !== undefined) {
        const trimmedOwner = ownerName.trim();
        if (!trimmedOwner || trimmedOwner.toLowerCase() === 'none') {
          update.ownerId = null;
          updatedFields.push('owner');
        } else {
          const owner = await Character.findOne({
            playthroughId,
            name: trimmedOwner,
          }).lean();
          if (!owner) {
            return validateToolOutput(
              { updated: false, error: `Owner character "${trimmedOwner}" not found` },
              updateSpecialItemOutput,
              'updateSpecialItem',
            );
          }
          update.ownerId = owner._id;
          updatedFields.push('owner');
        }
      }

      // Merge customFields (shallow) rather than replace, so partial updates work.
      if (customFields !== undefined) {
        update.customFields = { ...(specialItem.customFields || {}), ...customFields };
        updatedFields.push('customFields');
      }

      if (updatedFields.length === 0) {
        return validateToolOutput(
          { updated: false, error: 'No fields provided to update' },
          updateSpecialItemOutput,
          'updateSpecialItem',
        );
      }

      const updatedDoc = await SpecialItem.findByIdAndUpdate(
        specialItem._id,
        { $set: update },
        { returnDocument: 'after', runValidators: true },
      );

      // The pre-hook injects archivedAt:null/deletedAt:null into the filter, so
      // a special item archived/deleted between lookup and write matches nothing.
      if (!updatedDoc) {
        return validateToolOutput(
          { updated: false, error: `Special item "${specialItemName}" could not be updated (it may have been archived or removed)` },
          updateSpecialItemOutput,
          'updateSpecialItem',
        );
      }

      const lookChanged = description !== undefined || rarity !== undefined;
      const shouldRegenerate =
        regenerateImage === true || (regenerateImage !== false && lookChanged);

      if (shouldRegenerate) {
        queueImageGeneration(
          {
            name: finalName,
            description: description ?? specialItem.description,
            rarity: rarity ?? specialItem.rarity,
            category: specialItem.category,
          },
          'special-item',
          specialItem._id.toString(),
          worldId,
          userId,
        );
      }

      return validateToolOutput(
        { updated: true, specialItemName: finalName, updatedFields, imageRegenerating: shouldRegenerate },
        updateSpecialItemOutput,
        'updateSpecialItem',
      );
    },
  });
}