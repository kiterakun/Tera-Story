import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { upsertMapNodes } from '../../agents/mapAgent';
import { makeUpsertMapNodesTool } from '../../tools/upsertMapNodes';
import { MapNode } from '../../models/MapNode';
import { World } from '../../models/World';

async function makeRegionWithArea() {
  const userId = new mongoose.Types.ObjectId();
  const world = await World.create({
    name: 'Scale World',
    genre: 'fantasy',
    userId,
    mapScale: 'planet',
    description: 'A world',
  });
  const created = await upsertMapNodes({
    worldId: world._id.toString(),
    playthroughId: null,
    nodes: [
      {
        tierType: 'planet',
        name: 'Prime Planet',
        description: 'A planet.',
        area: 510,
        areaUnit: 'triệu km²',
        pos: { x: 0.5, y: 0.5 },
        mandatory: { climate: 'Temperate', environment: 'Forests', dangerLevel: 2, population: 1000000 },
        children: [
          {
            tierType: 'region',
            name: 'Central Region',
            description: 'A broad region.',
            area: 12,
            areaUnit: 'triệu km²',
            pos: { x: 0.5, y: 0.5 },
            mandatory: { terrainType: 'Hills', dangerLevel: 3, resources: ['Timber'], controllingFaction: 'Local authorities' },
          },
        ],
      },
    ],
  });
  expect(created.errors).toEqual([]);
  const region = await MapNode.findOne({ worldId: world._id, tierType: 'region' }).lean();
  if (!region) throw new Error('region fixture missing');
  return { world, region };
}

describe('map child scale discipline', () => {
  it('service rejects a child at least as large as its parent', async () => {
    const { world, region } = await makeRegionWithArea();
    const playthroughId = new mongoose.Types.ObjectId().toString();
    const result = await upsertMapNodes({
      worldId: world._id.toString(),
      playthroughId,
      collectErrors: true,
      nodes: [
        {
          tierType: 'location',
          name: 'Vast Territory',
          parentId: region._id.toString(),
          pos: { x: 0.3, y: 0.3 },
          area: 20,
          areaUnit: 'triệu km²',
          mandatory: { type: 'Territory', population: 100, defense: 1, leader: '' },
        },
      ],
    });
    expect(result.nodeIds).toEqual([]);
    expect(result.errors[0]?.error).toMatch(/smaller than its parent|at least as large/);
    expect(await MapNode.countDocuments({ tierType: 'location' })).toBe(0);
  });

  it('writer tool rejects a microscopic child with a fixable prose-only message', async () => {
    const { world, region } = await makeRegionWithArea();
    const playthroughId = new mongoose.Types.ObjectId().toString();
    const tool = makeUpsertMapNodesTool({
      worldId: world._id.toString(),
      playthroughId,
      chapterId: new mongoose.Types.ObjectId().toString(),
      language: 'en',
    });
    const result = await tool.execute!(
      {
        nodes: [
          {
            tierType: 'location',
            name: 'Tiny Cave',
            parentId: region._id.toString(),
            pos: { x: 0.3, y: 0.3 },
            area: 5,
            areaUnit: 'km²',
            mandatory: { type: 'Cave', population: 0, defense: 1, leader: '' },
          },
        ],
      },
      {} as never,
    ) as { nodeIds: string[]; errors?: Array<{ name: string; error: string }> };
    expect(result.nodeIds).toEqual([]);
    expect(result.errors?.[0]?.error).toMatch(/too small|mention it in the prose/);
    expect(await MapNode.countDocuments({ tierType: 'location' })).toBe(0);
  });

  it('accepts a plausibly-sized child territory', async () => {
    const { world, region } = await makeRegionWithArea();
    const playthroughId = new mongoose.Types.ObjectId().toString();
    const tool = makeUpsertMapNodesTool({
      worldId: world._id.toString(),
      playthroughId,
      chapterId: new mongoose.Types.ObjectId().toString(),
      language: 'en',
    });
    const result = await tool.execute!(
      {
        nodes: [
          {
            tierType: 'location',
            name: 'Emberford',
            parentId: region._id.toString(),
            pos: { x: 0.4, y: 0.4 },
            area: 8000,
            areaUnit: 'km²',
            mandatory: { type: 'Town', population: 3400, defense: 4, leader: 'Mayorin Col' },
          },
        ],
      },
      {} as never,
    ) as { nodeIds: string[]; errors?: Array<{ name: string; error: string }> };
    expect(result.errors ?? []).toEqual([]);
    expect(result.nodeIds).toHaveLength(1);
  });
});
