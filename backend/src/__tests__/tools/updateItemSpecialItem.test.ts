import { describe, it, expect, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';

// Mock the image queue so tests don't hit providers or the queue drainer.
const { queueImageGeneration } = vi.hoisted(() => ({ queueImageGeneration: vi.fn() }));
vi.mock('../../services/imageService', () => ({ queueImageGeneration }));

import { makeUpdateItemTool } from '../../tools/updateItem';
import { makeUpdateSpecialItemTool } from '../../tools/updateSpecialItem';
import { Item } from '../../models/Item';
import { SpecialItem } from '../../models/SpecialItem';
import { Character } from '../../models/Character';

describe('updateItem tool', () => {
  let playthroughId: string;
  let worldId: string;
  let userId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    playthroughId = new mongoose.Types.ObjectId().toString();
    worldId = new mongoose.Types.ObjectId().toString();
    userId = new mongoose.Types.ObjectId().toString();
  });

  it('updates description/rarity and regenerates the image by default', async () => {
    await Item.create({ playthroughId, name: 'Iron Sword', description: 'A plain blade', rarity: 'common' });

    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      itemName: 'Iron Sword',
      description: 'A blade reforged in dragonfire',
      rarity: 'epic',
    }, {} as never) as { updated: boolean; updatedFields: string[]; imageRegenerating: boolean };

    expect(result.updated).toBe(true);
    expect(result.updatedFields).toEqual(expect.arrayContaining(['description', 'rarity']));
    expect(result.imageRegenerating).toBe(true);
    expect(queueImageGeneration).toHaveBeenCalledTimes(1);

    const saved = await Item.findOne({ playthroughId, name: 'Iron Sword' }).lean();
    expect(saved?.rarity).toBe('epic');
  });

  it('is idempotent — running the same update twice converges to the same state', async () => {
    await Item.create({ playthroughId, name: 'Iron Sword', description: 'A plain blade', rarity: 'common', properties: { origin: 'forge' } });

    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const args = {
      itemName: 'Iron Sword',
      description: 'Reforged',
      rarity: 'rare' as const,
      properties: { enchanted: 'fire' },
      regenerateImage: false,
    };

    await tool.execute!(args, {} as never);
    await tool.execute!(args, {} as never);

    const items = await Item.find({ playthroughId, name: 'Iron Sword' }).lean();
    expect(items).toHaveLength(1);
    // Shallow merge keeps the original key and adds the new one (no duplication).
    expect(items[0]?.properties).toEqual({ origin: 'forge', enchanted: 'fire' });
  });

  it('transfers ownership to a character and can clear it', async () => {
    await Item.create({ playthroughId, name: 'Signet Ring', description: 'A ring', rarity: 'uncommon' });
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Kael', description: 'A thief', role: 'npc', status: 'active', dynamicStats: [],
    });

    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const granted = await tool.execute!({
      itemName: 'Signet Ring', ownerName: 'Kael', regenerateImage: false,
    }, {} as never) as { updated: boolean };
    expect(granted.updated).toBe(true);

    const owned = await Item.findOne({ playthroughId, name: 'Signet Ring' }).lean();
    const kael = await Character.findOne({ playthroughId, name: 'Kael' }).lean();
    expect(owned?.ownerId?.toString()).toBe(kael?._id.toString());

    const cleared = await tool.execute!({
      itemName: 'Signet Ring', ownerName: 'none', regenerateImage: false,
    }, {} as never) as { updated: boolean };
    expect(cleared.updated).toBe(true);
    const afterClear = await Item.findOne({ playthroughId, name: 'Signet Ring' }).lean();
    expect(afterClear?.ownerId).toBeFalsy();
  });

  it('rejects a rename that collides with an existing item', async () => {
    await Item.create({ playthroughId, name: 'Iron Sword', description: 'A', rarity: 'common' });
    await Item.create({ playthroughId, name: 'Steel Sword', description: 'B', rarity: 'common' });

    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      itemName: 'Iron Sword', newName: 'Steel Sword', regenerateImage: false,
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('already exists');
  });

  it('returns updated:false when the owner character is missing', async () => {
    await Item.create({ playthroughId, name: 'Locket', description: 'A', rarity: 'common' });

    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      itemName: 'Locket', ownerName: 'Ghost', regenerateImage: false,
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('returns updated:false when the item is missing', async () => {
    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      itemName: 'Ghost Blade', description: 'x',
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('returns updated:false when no fields are provided', async () => {
    await Item.create({ playthroughId, name: 'Iron Sword', description: 'A', rarity: 'common' });

    const tool = makeUpdateItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      itemName: 'Iron Sword',
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('No fields');
  });
});

describe('updateSpecialItem tool', () => {
  let playthroughId: string;
  let worldId: string;
  let userId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    playthroughId = new mongoose.Types.ObjectId().toString();
    worldId = new mongoose.Types.ObjectId().toString();
    userId = new mongoose.Types.ObjectId().toString();
  });

  it('merges customFields and is idempotent', async () => {
    await SpecialItem.create({
      playthroughId, name: 'Dragon Breath', description: 'A technique', category: 'Technique', rarity: 'rare',
      customFields: { Element: 'Fire' },
    });

    const tool = makeUpdateSpecialItemTool(playthroughId, worldId, userId);
    const args = {
      specialItemName: 'Dragon Breath',
      customFields: { Power: 90, Rank: 'A' },
      regenerateImage: false,
    };

    await tool.execute!(args, {} as never);
    await tool.execute!(args, {} as never);

    const items = await SpecialItem.find({ playthroughId, name: 'Dragon Breath' }).lean();
    expect(items).toHaveLength(1);
    expect(items[0]?.customFields).toEqual({ Element: 'Fire', Power: 90, Rank: 'A' });
  });

  it('transfers ownership and updates status', async () => {
    await SpecialItem.create({
      playthroughId, name: 'Dragon Breath', description: 'A technique', category: 'Technique', rarity: 'rare', customFields: {},
    });
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Hero', description: 'The chosen', role: 'protagonist', status: 'active', dynamicStats: [],
    });

    const tool = makeUpdateSpecialItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      specialItemName: 'Dragon Breath', ownerName: 'Hero', status: 'sealed', regenerateImage: false,
    }, {} as never) as { updated: boolean; updatedFields: string[] };

    expect(result.updated).toBe(true);
    expect(result.updatedFields).toEqual(expect.arrayContaining(['owner', 'status']));

    const saved = await SpecialItem.findOne({ playthroughId, name: 'Dragon Breath' }).lean();
    const hero = await Character.findOne({ playthroughId, name: 'Hero' }).lean();
    expect(saved?.ownerId?.toString()).toBe(hero?._id.toString());
    expect(saved?.status).toBe('sealed');
  });

  it('rejects a rename that collides with an existing special item', async () => {
    await SpecialItem.create({ playthroughId, name: 'Fireball', description: 'A', category: 'Spell', rarity: 'common', customFields: {} });
    await SpecialItem.create({ playthroughId, name: 'Ice Lance', description: 'B', category: 'Spell', rarity: 'common', customFields: {} });

    const tool = makeUpdateSpecialItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      specialItemName: 'Fireball', newName: 'Ice Lance', regenerateImage: false,
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('already exists');
  });

  it('returns updated:false when the special item is missing', async () => {
    const tool = makeUpdateSpecialItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      specialItemName: 'Ghost Skill', description: 'x',
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('returns updated:false when no fields are provided', async () => {
    await SpecialItem.create({ playthroughId, name: 'Fireball', description: 'A', category: 'Spell', rarity: 'common', customFields: {} });

    const tool = makeUpdateSpecialItemTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      specialItemName: 'Fireball',
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('No fields');
  });
});