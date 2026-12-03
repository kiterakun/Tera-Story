import { describe, it, expect, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';

// Mock the image queue so tests don't hit providers or the queue drainer.
const { queueImageGeneration } = vi.hoisted(() => ({ queueImageGeneration: vi.fn() }));
vi.mock('../../services/imageService', () => ({ queueImageGeneration }));

import { makeUpdateCharacterTool } from '../../tools/updateCharacter';
import { Character } from '../../models/Character';

describe('updateCharacter tool', () => {
  let playthroughId: string;
  let worldId: string;
  let userId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    playthroughId = new mongoose.Types.ObjectId().toString();
    worldId = new mongoose.Types.ObjectId().toString();
    userId = new mongoose.Types.ObjectId().toString();
  });

  it('updates narrative profile fields and reports them', async () => {
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Kael', description: 'A quiet swordsman', role: 'npc', status: 'active',
      dynamicStats: [], background: '', personality: '', goals: '', appearance: '',
    });

    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Kael',
      personality: 'Haunted and relentless',
      goals: 'Find the ones who burned his village',
      regenerateImage: false,
    }, {} as never) as { updated: boolean; updatedFields: string[] };

    expect(result.updated).toBe(true);
    expect(result.updatedFields).toEqual(expect.arrayContaining(['personality', 'goals']));

    const saved = await Character.findOne({ playthroughId, name: 'Kael' }).lean();
    expect(saved?.personality).toBe('Haunted and relentless');
    expect(queueImageGeneration).not.toHaveBeenCalled();
  });

  it('can update the protagonist', async () => {
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Hero', description: 'The chosen one', role: 'protagonist', status: 'active',
      dynamicStats: [],
    });

    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Hero',
      description: 'Now bearing a royal aura after ascending',
      regenerateImage: false,
    }, {} as never) as { updated: boolean };

    expect(result.updated).toBe(true);
    const saved = await Character.findOne({ playthroughId, role: 'protagonist' }).lean();
    expect(saved?.description).toContain('royal aura');
  });

  it('regenerates the portrait when appearance changes (default)', async () => {
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Mira', description: 'A masked stranger', role: 'npc', status: 'active',
      dynamicStats: [], appearance: 'Hooded, face hidden',
    });

    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Mira',
      appearance: 'Unmasked, silver-eyed noble',
    }, {} as never) as { updated: boolean; imageRegenerating: boolean };

    expect(result.updated).toBe(true);
    expect(result.imageRegenerating).toBe(true);
    expect(queueImageGeneration).toHaveBeenCalledTimes(1);
  });

  it('rejects a rename that collides with an existing name', async () => {
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Kael', description: 'A swordsman', role: 'npc', status: 'active', dynamicStats: [],
    });
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Varek', description: 'A rival', role: 'npc', status: 'active', dynamicStats: [],
    });

    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Kael',
      newName: 'Varek',
      regenerateImage: false,
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('already exists');
  });

  it('returns updated:false when the character is missing', async () => {
    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Ghost',
      description: 'x',
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('refuses to demote the protagonist to an NPC', async () => {
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Hero', description: 'The chosen one', role: 'protagonist', status: 'active',
      dynamicStats: [],
    });

    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Hero',
      role: 'npc',
      regenerateImage: false,
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('protagonist');
    const saved = await Character.findOne({ playthroughId, name: 'Hero' }).lean();
    expect(saved?.role).toBe('protagonist');
  });

  it('refuses to create a second protagonist', async () => {
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Hero', description: 'The chosen one', role: 'protagonist', status: 'active',
      dynamicStats: [],
    });
    await Character.create({
      playthroughId, worldId, userId,
      name: 'Rival', description: 'A would-be hero', role: 'npc', status: 'active',
      dynamicStats: [],
    });

    const tool = makeUpdateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      characterName: 'Rival',
      role: 'protagonist',
      regenerateImage: false,
    }, {} as never) as { updated: boolean; error?: string };

    expect(result.updated).toBe(false);
    expect(result.error).toContain('already exists');
    const protagonists = await Character.find({ playthroughId, role: 'protagonist' }).lean();
    expect(protagonists).toHaveLength(1);
  });
});