/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { makeDiscoverLocationTool } from '../../tools/discoverLocation';
import { makeInitiateCombatTool } from '../../tools/initiateCombat';
import { Location } from '../../models/Location';
import { CombatEncounter } from '../../models/CombatEncounter';
import { Character } from '../../models/Character';
import { Region } from '../../models/Region';
import { World } from '../../models/World';

/**
 * Idempotency regression tests.
 *
 * The writer agent's Pass 2 can be re-run on resume (statefulOrchestrator).
 * Tools that create state (discoverLocation, initiateCombat) must be
 * idempotent: calling them twice for the same playthrough/chapter must not
 * create duplicates. These tests pin that contract.
 */

describe('discoverLocation idempotency', () => {
  let playthroughId: string;
  let worldId: string;
  let regionId: string;

  beforeEach(async () => {
    playthroughId = new mongoose.Types.ObjectId().toString();
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({
      name: 'Idempotency Test World',
      description: 'A world for idempotency tests',
      genre: 'fantasy',
      userId,
      resourceTemplates: [],
      locationResourceTemplates: [],
      organizationTemplates: [],
    });
    worldId = String(world._id);
    const region = await Region.create({
      continentId: new mongoose.Types.ObjectId(),
      name: 'Test Region',
      description: 'A region',
      terrainType: 'forest',
      dangerLevel: 2,
      neighborRegions: [],
      resources: [],
    });
    regionId = String(region._id);
  });

  it('second call with same name returns the existing location (no duplicate)', async () => {
    const tool = makeDiscoverLocationTool({ playthroughId, regionId, worldId });

    const first = await tool.execute!({
      name: 'Willowbrook',
      description: 'A quiet village',
      type: 'town',
    }, {} as any) as any;

    const second = await tool.execute!({
      name: 'Willowbrook',
      description: 'A quiet village (retry)',
      type: 'town',
    }, {} as any) as any;

    expect(first.locationId).toBe(second.locationId);
    const count = await Location.countDocuments({ playthroughId, regionId, name: 'Willowbrook' });
    expect(count).toBe(1);
  });

  it('different names create different locations', async () => {
    const tool = makeDiscoverLocationTool({ playthroughId, regionId, worldId });

    await tool.execute!({ name: 'Willowbrook', description: 'A village', type: 'town' }, {} as any) as any;
    await tool.execute!({ name: 'Dark Hollow', description: 'A cave', type: 'dungeon' }, {} as any) as any;

    const count = await Location.countDocuments({ playthroughId, regionId });
    expect(count).toBe(2);
  });
});

describe('initiateCombat idempotency', () => {
  let playthroughId: string;
  let chapterId: string;

  beforeEach(async () => {
    playthroughId = new mongoose.Types.ObjectId().toString();
    chapterId = new mongoose.Types.ObjectId().toString();

    // Protagonist + enemy must exist for the tool to build combatants
    await Character.create({
      playthroughId,
      worldId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      name: 'Hero',
      description: 'The protagonist',
      role: 'protagonist',
      status: 'active',
      dynamicStats: [{ k: 'HP', v: 100, t: 'pool', maxV: 100 }],
    });
    await Character.create({
      playthroughId,
      worldId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      name: 'Goblin',
      description: 'An enemy',
      role: 'npc',
      status: 'active',
      dynamicStats: [],
    });
  });

  it('second call for same chapter returns the existing active combat', async () => {
    const tool = makeInitiateCombatTool(playthroughId, chapterId);

    const first = await tool.execute!({
      context: 'A goblin attacks',
      enemies: [{ characterName: 'Goblin', maxHp: 30 }],
      availableActions: ['Attack', 'Defend', 'Flee'],
    }, {} as any) as any;

    const second = await tool.execute!({
      context: 'A goblin attacks (retry)',
      enemies: [{ characterName: 'Goblin', maxHp: 30 }],
      availableActions: ['Attack', 'Defend', 'Flee'],
    }, {} as any) as any;

    expect(first.combatId).toBe(second.combatId);
    const count = await CombatEncounter.countDocuments({ playthroughId, chapterId, status: 'active' });
    expect(count).toBe(1);
  });
});