import { tool } from 'ai';
import { z } from 'zod';
import { Item } from '../models/Item';
import { Character } from '../models/Character';
import { queueImageGeneration } from '../services/imageService';
import { createItemOutput, validateToolOutput } from './schemas';

export function makeCreateItemTool(playthroughId: string, worldId: string, userId: string, chapterId?: string) {
  return tool({
    description: 'Create a new item in the story',
    inputSchema: z.object({
      name: z.string().describe('The item name'),
      description: z.string().describe('A brief description of the item'),
      rarity: z
        .enum(['common', 'uncommon', 'rare', 'epic', 'legendary'])
        .describe('The rarity tier of the item'),
      ownerName: z
        .string()
        .optional()
        .describe('Name of the character who owns this item'),
    }),
    execute: async ({ name, description, rarity, ownerName }) => {
      const existingItem = await Item.findOne({
        playthroughId,
        name,
        archivedAt: null,
      }).lean();
      if (existingItem) {
        return validateToolOutput({
          itemId: existingItem._id.toString(),
          name,
        }, createItemOutput, 'createItem');
      }

      let ownerId: string | undefined;

      if (ownerName) {
        const owner = await Character.findOne({
          playthroughId,
          name: ownerName,
        }).lean();
        if (owner) {
          ownerId = owner._id.toString();
        }
      }

      const item = await Item.create({
        name,
        description,
        rarity,
        playthroughId,
        ...(ownerId ? { ownerId } : {}),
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
