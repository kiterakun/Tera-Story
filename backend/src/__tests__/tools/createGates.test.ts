import { describe, it, expect, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';

const { queueImageGeneration } = vi.hoisted(() => ({ queueImageGeneration: vi.fn() }));
vi.mock('../../services/imageService', () => ({ queueImageGeneration }));

import { makeCreateCharacterTool } from '../../tools/createCharacter';
import { makeCreateItemTool } from '../../tools/createItem';
import { makeCreateSpecialItemTool } from '../../tools/createSpecialItem';
import { makeCreateOrganizationTool } from '../../tools/createOrganization';
import { Character } from '../../models/Character';
import { Item } from '../../models/Item';
import { Organization } from '../../models/Organization';
import { Playthrough } from '../../models/Playthrough';
import { SpecialItem } from '../../models/SpecialItem';
import { SpecialItemTemplate } from '../../models/SpecialItemTemplate';
import { World } from '../../models/World';

const WHY = 'Recurring figure who will shape upcoming chapters';

describe('creator tool gates (markup evidence, budgets, rarity floor, image thresholds)', () => {
  let playthroughId: string;
  let userId: string;
  let worldId: string;
  let chapterId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = new mongoose.Types.ObjectId().toString();
    chapterId = new mongoose.Types.ObjectId().toString();
    const world = await World.create({
      mapScale: 'world', name: 'Gate World', description: 'A world', genre: 'fantasy', userId,
    });
    worldId = world._id.toString();
    const pt = await Playthrough.create({ name: 'Gate Run', worldId: world._id, userId });
    playthroughId = pt._id.toString();
    // Special-item creation now rejects unknown categories — seed a template.
    await SpecialItemTemplate.create({
      worldId: world._id,
      category: 'Technique',
      description: 'Test techniques',
      fields: [{ name: 'Power', type: 'number' }],
    });
  });

  it('rejects a character with no [[char:]] markup in the prose', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, 'Mira smiled and said nothing more.');
    const result = await tool.execute!({
      name: 'Mira', description: 'A masked stranger', role: 'npc', significance: 'key', whyItMatters: WHY,
    }, {} as never) as { error?: string };
    expect(result.error).toMatch(/markup/);
    expect(await Character.countDocuments({ playthroughId })).toBe(0);
  });

  it('creates a supporting character from markup, persists significance, and queues no portrait', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, '[[char:Mira]] watched from the shadows.');
    const result = await tool.execute!({
      name: 'Mira', description: 'A masked stranger', role: 'npc', significance: 'supporting', whyItMatters: WHY,
    }, {} as never) as { characterId?: string; error?: string };
    expect(result.error).toBeUndefined();
    expect(result.characterId).toBeDefined();
    expect(queueImageGeneration).not.toHaveBeenCalled();
    const saved = await Character.findById(result.characterId).lean();
    expect(saved?.significance).toBe('supporting');
  });

  it('enforces the per-chapter character budget of 3', async () => {
    const names = ['An', 'Binh', 'Chi', 'Dung'];
    const text = names.map((n) => `[[char:${n}]] appears.`).join(' ');
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, text);
    for (const name of names.slice(0, 3)) {
      const r = await tool.execute!({
        name, description: `${name}`, role: 'npc', significance: 'supporting', whyItMatters: WHY,
      }, {} as never) as { characterId?: string };
      expect(r.characterId).toBeDefined();
    }
    const fourth = await tool.execute!({
      name: 'Dung', description: 'Dung', role: 'npc', significance: 'supporting', whyItMatters: WHY,
    }, {} as never) as { error?: string };
    expect(fourth.error).toMatch(/already created 3/);
    expect(await Character.countDocuments({ playthroughId })).toBe(3);
  });

  it('returns the existing character for a diacritic-normalized duplicate name', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, '[[char:Nguyễn An]] and [[char:Nguyen An]] are mentioned.');
    const first = await tool.execute!({
      name: 'Nguyễn An', description: 'A scout', role: 'npc', significance: 'key', whyItMatters: WHY,
    }, {} as never) as { characterId?: string };
    const second = await tool.execute!({
      name: 'Nguyen An', description: 'A scout', role: 'npc', significance: 'key', whyItMatters: WHY,
    }, {} as never) as { characterId?: string };
    expect(second.characterId).toBe(first.characterId);
    expect(await Character.countDocuments({ playthroughId })).toBe(1);
  });

  it('creates a common-rarity item (no rarity floor) without a portrait', async () => {
    const tool = makeCreateItemTool(playthroughId, worldId, userId, chapterId, 'He took the [[item:Old Rope:common]].');
    const result = await tool.execute!({
      name: 'Old Rope', description: 'A sturdy rope', rarity: 'common', whyItMatters: WHY,
    }, {} as never) as { itemId?: string; error?: string };
    expect(result.error).toBeUndefined();
    expect(result.itemId).toBeDefined();
    expect(queueImageGeneration).not.toHaveBeenCalled();
    expect(await Item.countDocuments({ playthroughId })).toBe(1);
  });

  it('creates an uncommon item without a portrait, and a rare item with one', async () => {
    const text = '[[item:Travel Cloak:uncommon]] and [[item:Moonlit Blade:rare]]';
    const tool = makeCreateItemTool(playthroughId, worldId, userId, chapterId, text);
    const uncommon = await tool.execute!({
      name: 'Travel Cloak', description: 'A warm cloak', rarity: 'uncommon', whyItMatters: WHY,
    }, {} as never) as { itemId?: string; error?: string };
    expect(uncommon.itemId).toBeDefined();
    expect(queueImageGeneration).not.toHaveBeenCalled();

    const rare = await tool.execute!({
      name: 'Moonlit Blade', description: 'A glowing blade', rarity: 'rare', whyItMatters: WHY,
    }, {} as never) as { itemId?: string; error?: string };
    expect(rare.itemId).toBeDefined();
    expect(queueImageGeneration).toHaveBeenCalledTimes(1);
  });

  it('enforces the per-chapter special-item budget of 2', async () => {
    const text = '[[special:Skill A:rare]] [[special:Skill B:rare]] [[special:Skill C:rare]]';
    const tool = makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, text);
    for (const name of ['Skill A', 'Skill B']) {
      const r = await tool.execute!({
        name, description: name, category: 'Technique', rarity: 'rare', whyItMatters: WHY,
      }, {} as never) as { specialItemId?: string; error?: string };
      expect(r.specialItemId).toBeDefined();
    }
    const third = await tool.execute!({
      name: 'Skill C', description: 'Skill C', category: 'Technique', rarity: 'rare', whyItMatters: WHY,
    }, {} as never) as { error?: string };
    expect(third.error).toMatch(/already created 2/);
    expect(await SpecialItem.countDocuments({ playthroughId })).toBe(2);
  });

  it('rejects an organization without [[org:]] markup', async () => {
    const tool = makeCreateOrganizationTool(playthroughId, worldId, userId, chapterId, 'The guild watched in silence.');
    const result = await tool.execute!({
      name: 'Azure Guild', description: 'Merchants', type: 'guild', whyItMatters: WHY,
    }, {} as never) as { error?: string };
    expect(result.error).toMatch(/markup/);
    expect(await Organization.countDocuments({ playthroughId })).toBe(0);
  });
});
