import { tool } from 'ai';
import { z } from 'zod';
import { Item } from '../models/Item';
import { Character } from '../models/Character';
import { queueImageGeneration } from '../services/imageService';
import { updateItemOutput, validateToolOutput } from './schemas';

/**
 * Full item update for the writer agent (Pass 2).
 *
 * Use when an EXISTING item changes as the story develops: it changes hands
 * (owner transfer), is reforged/upgraded (rarity), its true nature is revealed
 * (description / newName), it is damaged/destroyed/lost/consumed (status), or
 * it gains custom properties.
 *
 * Idempotency: every field is SET to an absolute value (never a relative
 * delta), so re-running the same update (e.g. on chapter resume) converges to
 * the same state. The only non-idempotent side effect is portrait/image
 * regeneration, which is fire-and-forget and matches updateCharacter.
 *
 * Overlap note: `updateEntityStatus` also changes item status. Prefer this tool
 * when status is updated together with other fields; use updateEntityStatus for
 * a pure status flip. Both set an absolute status, so they never conflict.
 */
export function makeUpdateItemTool(
  playthroughId: string,
  worldId: string,
  userId: string,
) {
  return tool({
    description:
      'Update an EXISTING item as the story develops — description, rarity, status, owner (transfer), or properties. Use when an item changes hands, is reforged/upgraded, its true nature is revealed, or it is damaged. Only provided fields are changed; values are CONCISE and factual. For a pure status change (destroyed/lost/consumed) updateEntityStatus also works. Do NOT use this to create items — use createItem.',
    inputSchema: z.object({
      itemName: z.string().describe('Current name of the item to update'),
      newName: z
        .string()
        .optional()
        .describe('Optional new name (e.g. the item\'s true name is revealed). Must be unique within the story.'),
      description: z.string().optional().describe('Updated short description of the item'),
      rarity: z
        .enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])
        .optional()
        .describe('Updated rarity tier'),
      status: z
        .enum(['active', 'destroyed', 'lost', 'consumed'])
        .optional()
        .describe('Updated status'),
      ownerName: z
        .string()
        .optional()
        .describe('New owner character name (to transfer ownership). Pass an empty string or "none" to clear ownership.'),
      properties: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe('Key-value properties to MERGE into the item\'s existing properties'),
      regenerateImage: z
        .boolean()
        .optional()
        .describe('Force a new item image. Defaults to true when description or rarity changes; set false to keep the current image.'),
      reason: z.string().optional().describe('Brief in-story reason for the change (for logging)'),
    }),
    execute: async ({
      itemName,
      newName,
      description,
      rarity,
      status,
      ownerName,
      properties,
      regenerateImage,
    }) => {
      const item = await Item.findOne({
        playthroughId,
        name: itemName,
      }).lean();

      if (!item) {
        return validateToolOutput(
          { updated: false, error: `Item "${itemName}" not found` },
          updateItemOutput,
          'updateItem',
        );
      }

      const update: Record<string, unknown> = {};
      const updatedFields: string[] = [];
      let finalName = item.name;

      // Name change (guard the partial unique index on {playthroughId, name}).
      if (newName !== undefined && newName.trim() && newName.trim() !== item.name) {
        const trimmedNewName = newName.trim();
        const conflict = await Item.findOne({
          playthroughId,
          name: trimmedNewName,
          _id: { $ne: item._id },
        }).lean();
        if (conflict) {
          return validateToolOutput(
            { updated: false, error: `Another item named "${trimmedNewName}" already exists` },
            updateItemOutput,
            'updateItem',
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
              updateItemOutput,
              'updateItem',
            );
          }
          update.ownerId = owner._id;
          updatedFields.push('owner');
        }
      }

      // Merge properties (shallow) rather than replace, so partial updates work.
      if (properties !== undefined) {
        update.properties = { ...(item.properties || {}), ...properties };
        updatedFields.push('properties');
      }

      if (updatedFields.length === 0) {
        return validateToolOutput(
          { updated: false, error: 'No fields provided to update' },
          updateItemOutput,
          'updateItem',
        );
      }

      const updatedDoc = await Item.findByIdAndUpdate(
        item._id,
        { $set: update },
        { returnDocument: 'after', runValidators: true },
      );

      // The pre-hook injects archivedAt:null/deletedAt:null into the filter, so
      // an item archived/deleted between lookup and write matches nothing.
      if (!updatedDoc) {
        return validateToolOutput(
          { updated: false, error: `Item "${itemName}" could not be updated (it may have been archived or removed)` },
          updateItemOutput,
          'updateItem',
        );
      }

      const lookChanged = description !== undefined || rarity !== undefined;
      const shouldRegenerate =
        regenerateImage === true || (regenerateImage !== false && lookChanged);

      if (shouldRegenerate) {
        queueImageGeneration(
          {
            name: finalName,
            description: description ?? item.description,
            rarity: rarity ?? item.rarity,
          },
          'item',
          item._id.toString(),
          worldId,
          userId,
        );
      }

      return validateToolOutput(
        { updated: true, itemName: finalName, updatedFields, imageRegenerating: shouldRegenerate },
        updateItemOutput,
        'updateItem',
      );
    },
  });
}