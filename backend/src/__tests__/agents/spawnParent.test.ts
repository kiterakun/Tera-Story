import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';

vi.mock('ai', () => ({
  streamText: vi.fn(),
}));

import { streamText } from 'ai';
import { resolveSpawnParent } from '../../agents/mapAgent';
import { MapNode } from '../../models/MapNode';
import { World } from '../../models/World';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

const PLANET_MANDATORY = { climate: 'Temperate', environment: 'Forests', dangerLevel: 3, population: 1000000 };
const regionMandatory = (dangerLevel: number) => ({
  terrainType: 'Hills',
  dangerLevel,
  resources: ['Timber'],
  controllingFaction: 'Local authorities',
});

async function makeWorld(scale: string) {
  return World.create({
    name: 'Spawn World',
    genre: 'fantasy',
    description: 'A world for spawning',
    userId: new mongoose.Types.ObjectId(),
    mapScale: scale,
  });
}

async function makeNode(worldId: string, partial: Record<string, unknown>) {
  return MapNode.create({
    worldId,
    parentId: null,
    playthroughId: null,
    pos: { x: 0.5, y: 0.5 },
    status: 'known',
    ...partial,
  });
}

describe('resolveSpawnParent', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('picks the safest descendant region under the chosen anchor branch', async () => {
    const world = await makeWorld('planet');
    const planet = await makeNode(world._id.toString(), {
      tierType: 'planet', level: 2, name: 'Prime', area: 510, areaUnit: 'triệu km²', mandatory: PLANET_MANDATORY,
    });
    const dangerous = await makeNode(world._id.toString(), {
      tierType: 'region', level: 3, name: 'Ashlands', parentId: planet._id, area: 9, areaUnit: 'triệu km²', mandatory: regionMandatory(9),
    });
    const safe = await makeNode(world._id.toString(), {
      tierType: 'region', level: 3, name: 'Safeharbor', parentId: planet._id, area: 4, areaUnit: 'triệu km²', mandatory: regionMandatory(2),
    });

    // No request: safest region overall.
    expect((await resolveSpawnParent(world._id.toString()))._id.toString()).toBe(safe._id.toString());
    // Anchor = planet (e.g. a planet picked under a world root): safest below it.
    expect((await resolveSpawnParent(world._id.toString(), planet._id.toString()))._id.toString()).toBe(safe._id.toString());
    // Explicit region anchor is respected even when dangerous.
    expect((await resolveSpawnParent(world._id.toString(), dangerous._id.toString()))._id.toString()).toBe(dangerous._id.toString());
  });

  it('generates the missing region under an anchor that has none (LLM spec)', async () => {
    mockedStreamText.mockImplementation(() => ({
      text: Promise.resolve(JSON.stringify({
        name: 'Ember Coast',
        description: 'Ashen shores.',
        mandatory: { terrainType: 'Ash coast', dangerLevel: 5, resources: ['Obsidian'], controllingFaction: 'Ember Court' },
        area: 12,
        areaUnit: 'triệu km²',
        pos: { x: 0.4, y: 0.4 },
      })),
    }));
    const world = await makeWorld('planet');
    const planet = await makeNode(world._id.toString(), {
      tierType: 'planet', level: 2, name: 'Prime', area: 510, areaUnit: 'triệu km²', mandatory: PLANET_MANDATORY,
    });

    const region = await resolveSpawnParent(world._id.toString(), planet._id.toString(), { model: {} as never, language: 'en' });
    expect(region.tierType).toBe('region');
    expect(region.name).toBe('Ember Coast');
    expect(region.parentId?.toString()).toBe(planet._id.toString());
  });

  it('generates the full missing chain deterministically when no model is given', async () => {
    const world = await makeWorld('world');
    const root = await makeNode(world._id.toString(), {
      tierType: 'world', level: 1, name: 'Only World', mandatory: {},
    });

    const region = await resolveSpawnParent(world._id.toString(), root._id.toString());
    expect(region.tierType).toBe('region');
    const planet = await MapNode.findById(region.parentId).lean();
    expect(planet?.tierType).toBe('planet');
    expect(planet?.parentId?.toString()).toBe(root._id.toString());
  });

  it('rejects invalid explicit spawn nodes with a clear 400', async () => {
    const world = await makeWorld('planet');
    const otherWorld = await makeWorld('planet');
    const planet = await makeNode(world._id.toString(), {
      tierType: 'planet', level: 2, name: 'Prime', area: 510, areaUnit: 'triệu km²', mandatory: PLANET_MANDATORY,
    });
    const location = await makeNode(world._id.toString(), {
      tierType: 'location', level: 4, name: 'Somewhere', parentId: planet._id, mandatory: { type: 'Town', population: 5, defense: 1, leader: '' },
    });
    const foreign = await makeNode(otherWorld._id.toString(), {
      tierType: 'region', level: 3, name: 'Foreign', mandatory: regionMandatory(1),
    });

    await expect(resolveSpawnParent(world._id.toString(), new mongoose.Types.ObjectId().toString())).rejects.toThrow(/does not exist/);
    await expect(resolveSpawnParent(world._id.toString(), foreign._id.toString())).rejects.toThrow(/different world/);
    await expect(resolveSpawnParent(world._id.toString(), location._id.toString())).rejects.toThrow(/region or a place above/);
    expect(planet.tierType).toBe('planet');
  });
});
