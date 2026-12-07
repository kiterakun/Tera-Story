import { tool } from 'ai';
import { z } from 'zod';
import { Item } from '../models/Item';
import { queueImageGeneration } from '../services/imageService';
import { createItemOutput, validateToolOutput } from './schemas';

export function makeCreateItemTool(playthroughId: string, worldId: string, userId: string, chapterId?: string) {
  return tool({
    description:
      'Create a new item in the story. Items always belong to the protagonist — they go straight into the protagonist\'s inventory. Only create items the protagonist actually possesses.',
    inputSchema: z.object({
      name: z.string().describe('The item name'),
      description: z.string().describe('A brief description of the item'),
      rarity: z
        .enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])
        .describe('The rarity tier of the item'),
    }),
    execute: async ({ name, description, rarity }) => {
      const existingItem = await Item.findOne({
        playthroughId,
        name,
        archivedAt: null,
      }).lean();
      if (existingItem) {
        return validateToolOutput({
          itemId: existingItem._id.toString(),
          name,
          status: existingItem.status,
        }, createItemOutput, 'createItem');
      }

      const item = await Item.create({
        name,
        description,
        rarity,
        playthroughId,
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // Fire-and-forget image generation
      queueImageGeneration(
        { name, description, rarity },
        'item',
        item._id.toString(),
        worldId,
        userId
      );

      return validateToolOutput({ itemId: item._id.toString(), name }, createItemOutput, 'createItem');
    },
  });
}
