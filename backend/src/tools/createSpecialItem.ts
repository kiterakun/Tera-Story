import { tool } from 'ai';
import { z } from 'zod';
import { SpecialItem } from '../models/SpecialItem';
import { SpecialItemTemplate } from '../models/SpecialItemTemplate';
import { Playthrough } from '../models/Playthrough';
import { User } from '../models/User';
import { queueImageGeneration } from '../services/imageService';
import { createSpecialItemOutput, validateToolOutput } from './schemas';
import { findNormalizedDuplicate, hasMarkupEvidence } from './markupEvidence';

/** Hard per-chapter ceiling (not a quota — most chapters learn 0–1). */
export const MAX_NEW_SPECIAL_ITEMS_PER_CHAPTER = 2;

/** Rarities whose special items earn an automatic portrait. */
const IMAGE_RARITIES = new Set(['rare', 'epic', 'legendary']);

export function makeCreateSpecialItemTool(playthroughId: string, worldId: string, userId: string, chapterId?: string, chapterText?: string) {
  return tool({
    description:
      'Create a new special item (skill, technique, spiritual root, etc.) that the PROTAGONIST owns/learns. Special items are always the protagonist\'s — only create one when the protagonist actually acquires or learns it. GATES: the prose MUST contain a [[special:Name:rarity]] markup token (rarity must match), you MUST justify whyItMatters, common-tier creations are refused, and at most 2 new special items per chapter. The category MUST match one of the world\'s special item template categories. You MUST provide customFields with values for each field defined in the template (see AVAILABLE SPECIAL ITEM CATEGORIES in the prompt for field definitions).',
    inputSchema: z.object({
      name: z.string().describe('The special item name'),
      description: z.string().describe('A brief description of the special item'),
      category: z
        .string()
        .describe('The category of the special item — MUST match an existing template category from the world'),
      rarity: z
        .enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])
        .describe('The rarity tier of the special item'),
      customFields: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe('REQUIRED: Key-value pairs matching the template field definitions. Keys must match field names from the template. Values must match field types: string for text, number for number, one of the allowed options for enum fields. Example: { "Power": 85, "Element": "Fire", "Rank": "B" }'),
      whyItMatters: z.string().min(12).describe('Short justification: how will this change what the protagonist can do in upcoming story?'),
    }),
    execute: async ({ name, description, category, rarity, customFields }) => {
      // Gate 1 — markup evidence (name + rarity must match the prose token).
      if (chapterText !== undefined && !hasMarkupEvidence(chapterText, 'special', name, rarity)) {
        return validateToolOutput(
          { error: `Rejected: no [[special:${name}:${rarity}]] markup token in the chapter prose. Only marked abilities the protagonist learns are registered.` },
          createSpecialItemOutput,
          'createSpecialItem',
        );
      }

      // Gate 2 — normalized duplicate returns the existing special item.
      const candidates = await SpecialItem.find({ playthroughId, archivedAt: null })
        .select('name status category templateId')
        .lean();
      const duplicate = findNormalizedDuplicate(candidates, name);
      if (duplicate) {
        return validateToolOutput(
          {
            specialItemId: duplicate._id.toString(),
            name: duplicate.name,
            category: duplicate.category,
            templateMatched: !!duplicate.templateId,
            status: duplicate.status,
          },
          createSpecialItemOutput,
          'createSpecialItem',
        );
      }

      // Gate 3 — per-chapter budget.
      if (chapterId) {
        const createdThisChapter = await SpecialItem.countDocuments({ playthroughId, createdInChapterId: chapterId });
        if (createdThisChapter >= MAX_NEW_SPECIAL_ITEMS_PER_CHAPTER) {
          return validateToolOutput(
            { error: `Rejected: already created ${createdThisChapter} new special items this chapter (max ${MAX_NEW_SPECIAL_ITEMS_PER_CHAPTER}).` },
            createSpecialItemOutput,
            'createSpecialItem',
          );
        }
      }

      // Gate 4 — trivial techniques stay prose-only.
      if (rarity === 'common') {
        return validateToolOutput(
          { error: 'Rejected: common-tier special items are not registered. Register only notable abilities that change what the protagonist can do.' },
          createSpecialItemOutput,
          'createSpecialItem',
        );
      }

      // 1. Resolve worldId from playthrough
      const playthrough = await Playthrough.findById(playthroughId).lean();
      if (!playthrough) {
        return validateToolOutput({ error: 'Playthrough not found' }, createSpecialItemOutput, 'createSpecialItem');
      }

      // 2. Validate category against SpecialItemTemplate
      const template = await SpecialItemTemplate.findOne({
        worldId: playthrough.worldId,
        category,
      }).lean();

      let templateId: string | undefined;
      const warnings: string[] = [];
      if (template) {
        templateId = template._id.toString();
      } else {
        // Creation still proceeds (the story needs the entity), but the
        // unmatched category is reported so the model can correct it instead
        // of the orphan going unnoticed.
        warnings.push(`No special-item template matches category "${category}" — copy the category EXACTLY from AVAILABLE SPECIAL ITEM CATEGORIES.`);
      }

      // 3. Build validated customFields from template definition
      let finalCustomFields: Record<string, unknown> = {};
      if (template && template.fields && template.fields.length > 0) {
        for (const fieldDef of template.fields) {
          const val = customFields?.[fieldDef.name];
          if (val !== undefined) {
            // Type coercion based on field type
            if (fieldDef.type === 'number') {
              const num = Number(val);
              if (Number.isNaN(num)) warnings.push(`Field "${fieldDef.name}" needs a number — set to 0.`);
              finalCustomFields[fieldDef.name] = Number.isNaN(num) ? 0 : num;
            } else if (fieldDef.type === 'enum' && fieldDef.options && fieldDef.options.length > 0) {
              if (fieldDef.options.includes(String(val))) {
                finalCustomFields[fieldDef.name] = String(val);
              } else {
                warnings.push(`Field "${fieldDef.name}" value "${String(val)}" is not one of: ${fieldDef.options.join(', ')} — set to "${fieldDef.options[0]}".`);
                finalCustomFields[fieldDef.name] = fieldDef.options[0];
              }
            } else {
              finalCustomFields[fieldDef.name] = String(val);
            }
          } else if (fieldDef.required) {
            // Fill required fields with defaults
            if (fieldDef.type === 'number') finalCustomFields[fieldDef.name] = 0;
            else if (fieldDef.type === 'enum' && fieldDef.options?.length) finalCustomFields[fieldDef.name] = fieldDef.options[0];
            else finalCustomFields[fieldDef.name] = '';
          }
        }
        // Keys the template does not define are DROPPED (previously copied in
        // unchecked, persisting invisible junk fields).
        if (customFields) {
          for (const k of Object.keys(customFields)) {
            if (!(k in finalCustomFields)) {
              warnings.push(`Field "${k}" is not defined by the "${category}" template — dropped.`);
            }
          }
        }
      } else {
        finalCustomFields = customFields ?? {};
      }

      // 4. Create SpecialItem with templateId FK and validated customFields
      const specialItem = await SpecialItem.create({
        name,
        description,
        category,
        rarity,
        playthroughId,
        customFields: finalCustomFields,
        ...(templateId ? { templateId } : {}),
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // 5. Fire-and-forget image generation — rare+ only.
      if (IMAGE_RARITIES.has(rarity)) {
        queueImageGeneration(
          { name, description, rarity, category },
          'special-item',
          specialItem._id.toString(),
          worldId,
          userId
        );
      }

      // Advance the lifetime special-item counter (drives artifact_hunter).
      try {
        await User.findByIdAndUpdate(userId, { $inc: { totalSpecialItems: 1 } });
      } catch (err) {
        console.error('Failed to increment totalSpecialItems:', err);
      }

      return validateToolOutput({
        specialItemId: specialItem._id.toString(),
        name,
        category,
        templateMatched: !!template,
        ...(warnings.length > 0 ? { warnings } : {}),
      }, createSpecialItemOutput, 'createSpecialItem');
    },
  });
}
