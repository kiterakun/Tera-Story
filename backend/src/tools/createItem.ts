import { tool } from 'ai';
import { z } from 'zod';
import { Item } from '../models/Item';
import { queueImageGeneration } from '../services/imageService';
import { createItemOutput, validateToolOutput } from './schemas';
import { findNormalizedDuplicate, hasMarkupEvidence } from './markupEvidence';

/** Hard per-chapter ceiling (not a quota — most chapters create 0–1 items). */
export const MAX_NEW_ITEMS_PER_CHAPTER = 3;

/** Rarities whose items earn an automatic portrait. */
const IMAGE_RARITIES = new Set(['rare', 'epic', 'legendary']);

export function makeCreateItemTool(playthroughId: string, worldId: string, userId: string, chapterId?: string, chapterText?: string) {
  return tool({
    description:
      'Create a new item in the story. Items always belong to the protagonist — they go straight into the protagonist\'s inventory. GATES: the prose MUST contain a [[item:Name:rarity]] markup token (rarity must match), you MUST justify whyItMatters, and at most 3 new items per chapter. Only create items the protagonist actually possesses AND that will matter beyond this scene — everyday objects with no future use stay in prose (common rarity is allowed when the item clears that bar).',
    inputSchema: z.object({
      name: z.string().describe('The item name — must match an [[item:Name:rarity]] markup token in the chapter prose'),
      description: z.string().describe('A brief description of the item'),
      rarity: z
        .enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])
        .describe('The rarity tier of the item'),
      whyItMatters: z.string().min(12).describe('Short justification: how will the protagonist actually use/need this item in upcoming story?'),
      properties: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe('Optional item properties set at creation (e.g. { "damage": 25, "material": "meteorite iron", "durability": 80 }). Pick only properties that are true of this item; omit for plain items.'),
    }),
    execute: async ({ name, description, rarity, properties }) => {
      // Gate 1 — markup evidence (name + rarity must match the prose token).
      if (chapterText !== undefined && !hasMarkupEvidence(chapterText, 'item', name, rarity)) {
        return validateToolOutput(
          { error: `Rejected: no [[item:${name}:${rarity}]] markup token in the chapter prose. Only marked, protagonist-owned items are registered.` },
          createItemOutput,
          'createItem',
        );
      }

      // Gate 2 — normalized duplicate returns the existing item.
      const candidates = await Item.find({ playthroughId, archivedAt: null }).select('name status').lean();
      const duplicate = findNormalizedDuplicate(candidates, name);
      if (duplicate) {
        return validateToolOutput(
          {
            itemId: duplicate._id.toString(),
            name: duplicate.name,
            status: duplicate.status,
          },
          createItemOutput,
          'createItem',
        );
      }

      // Gate 3 — per-chapter budget.
      if (chapterId) {
        const createdThisChapter = await Item.countDocuments({ playthroughId, createdInChapterId: chapterId });
        if (createdThisChapter >= MAX_NEW_ITEMS_PER_CHAPTER) {
          return validateToolOutput(
            { error: `Rejected: already created ${createdThisChapter} new items this chapter (max ${MAX_NEW_ITEMS_PER_CHAPTER}).` },
            createItemOutput,
            'createItem',
          );
        }
      }

      const item = await Item.create({
        name,
        description,
        rarity,
        playthroughId,
        ...(properties && Object.keys(properties).length > 0 ? { properties } : {}),
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // Fire-and-forget image generation — rare+ only; lesser finds register
      // without portrait spend (manual regenerate remains available).
      if (IMAGE_RARITIES.has(rarity)) {
        queueImageGeneration(
          { name, description, rarity },
          'item',
          item._id.toString(),
          worldId,
          userId
        );
      }

      return validateToolOutput({ itemId: item._id.toString(), name }, createItemOutput, 'createItem');
    },
  });
}
