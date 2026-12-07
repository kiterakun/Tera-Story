import { tool } from 'ai';
import { z } from 'zod';
import { SpecialItem } from '../models/SpecialItem';
import { SpecialItemTemplate } from '../models/SpecialItemTemplate';
import { queueImageGeneration } from '../services/imageService';
import { updateSpecialItemOutput, validateToolOutput } from './schemas';

/**
 * Full special-item (skill / technique / ability) update for the writer agent
 * (Pass 2).
 *
 * Use when an EXISTING special item changes as the story develops: it grows
 * stronger (customFields e.g. power/rank), is sealed/lost/consumed (status),
 * its nature is revealed (description / newName), or its rarity tier shifts.
 *
 * Special items always belong to the protagonist, so there is no owner
 * transfer — a technique "learned" by someone else in the prose simply stays
 * in the protagonist's inventory.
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
      'Update an EXISTING special item (skill / technique / ability) as the story develops — description, rarity, status, or customFields (e.g. power level, rank, element). Use when an ability grows stronger or is sealed/lost. Only provided fields are changed; values are CONCISE and factual. For a pure status change (sealed/lost/consumed) updateEntityStatus also works. Do NOT use this to create special items — use createSpecialItem.',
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

      // Merge customFields (shallow) rather than replace, so partial updates work.
      // When the item has a template, merged fields are validated against it —
      // unknown keys and enum-invalid values used to persist invisibly.
      if (customFields !== undefined) {
        const template = specialItem.templateId
          ? await SpecialItemTemplate.findById(specialItem.templateId).lean()
          : await SpecialItemTemplate.findOne({ worldId, category: specialItem.category }).lean();
        if (template && template.fields && template.fields.length > 0) {
          const problems: string[] = [];
          const fieldByName = new Map(template.fields.map((f) => [f.name, f]));
          for (const [key, val] of Object.entries(customFields)) {
            const def = fieldByName.get(key);
            if (!def) {
              problems.push(`field "${key}" is not defined by the "${specialItem.category}" template`);
              continue;
            }
            if (def.type === 'number' && Number.isNaN(Number(val))) {
              problems.push(`field "${key}" must be a number`);
            } else if (def.type === 'enum' && def.options && def.options.length > 0 && !def.options.includes(String(val))) {
              problems.push(`field "${key}" must be one of: ${def.options.join(', ')}`);
            }
          }
          if (problems.length > 0) {
            return validateToolOutput(
              { updated: false, error: `Invalid customFields — ${problems.join('; ')}` },
              updateSpecialItemOutput,
              'updateSpecialItem',
            );
          }
        }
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