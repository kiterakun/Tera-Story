import { tool } from 'ai';
import { z } from 'zod';
import { SpecialItem } from '../models/SpecialItem';
import { SpecialItemTemplate } from '../models/SpecialItemTemplate';
import { Playthrough } from '../models/Playthrough';
import { User } from '../models/User';
import { queueImageGeneration } from '../services/imageService';
import { createSpecialItemOutput, validateToolOutput } from './schemas';
import { findNormalizedDuplicate, hasMarkupEvidence, normalizeEntityName } from './markupEvidence';

/** Hard per-chapter ceiling (not a quota — most chapters learn 0–1). */
export const MAX_NEW_SPECIAL_ITEMS_PER_CHAPTER = 2;

/** Rarities whose special items earn an automatic portrait. */
const IMAGE_RARITIES = new Set(['rare', 'epic', 'legendary']);

export function makeCreateSpecialItemTool(playthroughId: string, worldId: string, userId: string, chapterId?: string, chapterText?: string) {
  return tool({
    description:
      'Create a new special item (skill, technique, spiritual root, etc.) that the PROTAGONIST owns/learns. Special items are always the protagonist\'s — only create one when the protagonist actually acquires or learns it. GATES: the prose MUST contain a [[special:Name:rarity]] markup token (rarity must match), you MUST justify whyItMatters, and at most 2 new special items per chapter (common tier allowed when it clears the significance bar). The category MUST match one of the world\'s special item template categories. You MUST provide customFields with values for each field defined in the template (see AVAILABLE SPECIAL ITEM CATEGORIES in the prompt for field definitions).',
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


      // 1. Resolve worldId from playthrough
      const playthrough = await Playthrough.findById(playthroughId).lean();
      if (!playthrough) {
        return validateToolOutput({ error: 'Playthrough not found' }, createSpecialItemOutput, 'createSpecialItem');
      }

      // 2. Resolve the category against the world's templates. Matching uses
      // the same normalization as the markup gate (case/diacritic-insensitive)
      // because the model frequently paraphrases a prompt-listed category
      // ("Ky phap" for "Kỹ pháp", " technique " for "Technique") — an exact
      // Mongo equality check rejected those creations outright, and with only
      // a few tool steps the model often never recovered. A category that
      // does not normalize-match ANY template is still rejected with the
      // available list so the model can resend correctly.
      const allTemplates = await SpecialItemTemplate.find({ worldId: playthrough.worldId }).lean();
      const wantedCategory = normalizeEntityName(category);
      const template = allTemplates.find((t) => normalizeEntityName(t.category) === wantedCategory);

      if (!template) {
        const list = allTemplates.map((t) => t.category).join(', ') || '(none defined)';
        return validateToolOutput(
          { error: `Rejected: no special-item template matches category "${category}". Copy the category from AVAILABLE SPECIAL ITEM CATEGORIES. Available: ${list}.` },
          createSpecialItemOutput,
          'createSpecialItem',
        );
      }

      const canonicalCategory = template.category;
      const templateId = template._id.toString();
      const warnings: string[] = [];
      if (canonicalCategory !== category) {
        warnings.push(`Category "${category}" resolved to the template category "${canonicalCategory}".`);
      }

      // 3. Build validated customFields from the template definition.
      // Field keys and enum values are matched with the same normalization,
      // so harmless drift ("power"→"Power", "a"→"A", "sat thuong"→"Sát
      // thương") resolves to the canonical field/option instead of failing.
      // A missing REQUIRED field is default-filled with a warning (the item
      // is still created — losing the whole creation over one absent field
      // left marked abilities unregistered). Genuinely invalid values (a
      // non-numeric number, an enum outside its options even after
      // normalization) still reject with the reason so the model can resend.
      const fieldDefs = template.fields ?? [];
      const suppliedByNormalizedName = new Map<string, unknown>();
      if (customFields) {
        for (const [k, v] of Object.entries(customFields)) {
          const nk = normalizeEntityName(k);
          if (!suppliedByNormalizedName.has(nk)) suppliedByNormalizedName.set(nk, v);
        }
      }
      const problems: string[] = [];
      const finalCustomFields: Record<string, unknown> = {};
      for (const fieldDef of fieldDefs) {
        const val = suppliedByNormalizedName.get(normalizeEntityName(fieldDef.name));
        if (val !== undefined) {
          if (fieldDef.type === 'number') {
            const num = Number(val);
            if (Number.isNaN(num)) {
              problems.push(`field "${fieldDef.name}" must be a number (got "${String(val)}")`);
            } else {
              finalCustomFields[fieldDef.name] = num;
            }
          } else if (fieldDef.type === 'enum' && fieldDef.options && fieldDef.options.length > 0) {
            const wanted = normalizeEntityName(String(val));
            const matchedOption = fieldDef.options.find((o) => normalizeEntityName(o) === wanted);
            if (matchedOption !== undefined) {
              finalCustomFields[fieldDef.name] = matchedOption;
            } else {
              problems.push(`field "${fieldDef.name}" value "${String(val)}" is not one of: ${fieldDef.options.join(', ')}`);
            }
          } else {
            finalCustomFields[fieldDef.name] = String(val);
          }
        } else if (fieldDef.required) {
          const fallback =
            fieldDef.type === 'number'
              ? 0
              : fieldDef.type === 'enum' && fieldDef.options?.length
                ? fieldDef.options[0]
                : '';
          finalCustomFields[fieldDef.name] = fallback;
          warnings.push(`Required field "${fieldDef.name}" was missing — defaulted to ${JSON.stringify(fallback)}.`);
        }
      }
      if (problems.length > 0) {
        return validateToolOutput(
          { error: `Rejected: invalid customFields for category "${canonicalCategory}" — ${problems.join('; ')}. Resend with corrected customFields.` },
          createSpecialItemOutput,
          'createSpecialItem',
        );
      }
      if (customFields) {
        for (const k of Object.keys(customFields)) {
          const nk = normalizeEntityName(k);
          if (!fieldDefs.some((f) => normalizeEntityName(f.name) === nk)) {
            warnings.push(`Field "${k}" is not defined by the "${canonicalCategory}" template — dropped.`);
          }
        }
      }

      // 4. Create SpecialItem with templateId FK and validated customFields.
      // The stored category is the template's canonical string, never the
      // model's possibly-drifted spelling.
      const specialItem = await SpecialItem.create({
        name,
        description,
        category: canonicalCategory,
        rarity,
        playthroughId,
        customFields: finalCustomFields,
        ...(templateId ? { templateId } : {}),
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // 5. Fire-and-forget image generation — rare+ only.
      if (IMAGE_RARITIES.has(rarity)) {
        queueImageGeneration(
          { name, description, rarity, category: canonicalCategory },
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
        category: canonicalCategory,
        templateMatched: !!template,
        ...(warnings.length > 0 ? { warnings } : {}),
      }, createSpecialItemOutput, 'createSpecialItem');
    },
  });
}
