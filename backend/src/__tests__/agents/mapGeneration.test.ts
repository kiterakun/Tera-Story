import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';

vi.mock('ai', () => ({
  streamText: vi.fn(),
}));

import { streamText } from 'ai';
import { generateWorldMapSkeleton } from '../../agents/mapDraftAgent';
import { ensureWorldMapSeeded } from '../../agents/mapAgent';
import { MapNode } from '../../models/MapNode';
import { World } from '../../models/World';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

function draftJson() {
  return JSON.stringify({
    nodes: [
      {
        tierType: 'planet',
        name: 'Ember Prime',
        description: 'A volcanic world.',
        area: 510,
        areaUnit: 'triệu km²',
        mandatory: { climate: 'Hot and dry', environment: 'Volcanic plains', dangerLevel: 6, population: 2000000 },
        children: [
          {
            tierType: 'region',
            name: 'Ember Coast',
            description: 'Ashen shores.',
            area: 12,
            areaUnit: 'triệu km²',
            mandatory: { terrainType: 'Ash coast', dangerLevel: 5, resources: ['Obsidian'], controllingFaction: 'Ember Court' },
            children: [
              {
                tierType: 'location',
                name: 'Tiny Cave',
                description: 'Should be dropped: draft skeletons stop above location.',
                area: 5,
                areaUnit: 'km²',
                mandatory: { type: 'Cave', population: 0, defense: 1, leader: '' },
              },
            ],
          },
          {
            tierType: 'region',
            name: 'Pebble Shore',
            description: 'Microscopic under its planet — pruned by scale discipline.',
            area: 5,
            areaUnit: 'km²',
            mandatory: { terrainType: 'Shore', dangerLevel: 1, resources: [], controllingFaction: 'None' },
          },
        ],
      },
    ],
  });
}

describe('generateWorldMapSkeleton (shared generation core)', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('validates the draft: drops location + microscopic children and assigns a varied pos', async () => {
    mockedStreamText.mockImplementation(() => ({ text: Promise.resolve(draftJson()) }));
    const draft = await generateWorldMapSkeleton({
      worldDescription: 'A volcanic world',
      genre: 'fantasy',
      scale: 'planet',
      model: {} as never,
      language: 'en',
    });
    expect(draft.nodes).toHaveLength(1);
    expect(draft.nodes[0]?.name).toBe('Ember Prime');
    expect(draft.nodes[0]?.children?.map((c) => c.name)).toEqual(['Ember Coast']);
    expect(draft.nodes[0]?.children?.[0]?.children ?? []).toEqual([]);
    const pos = draft.nodes[0]?.children?.[0]?.pos;
    expect(pos).toBeDefined();
    expect(pos!.x === 0.5 && pos!.y === 0.5).toBe(false);
  });

  it('throws when nothing valid survives validation', async () => {
    mockedStreamText.mockImplementation(() => ({
      text: Promise.resolve(JSON.stringify({ nodes: [{ tierType: 'planet', name: 'Broken', mandatory: {} }] })),
    }));
    await expect(
      generateWorldMapSkeleton({
        worldDescription: 'Broken',
        genre: 'fantasy',
        scale: 'planet',
        model: {} as never,
        language: 'en',
      }),
    ).rejects.toThrow(/empty or invalid/);
  });
});

describe('ensureWorldMapSeeded via the shared flow', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('seeds the LLM-generated skeleton with real names and stays idempotent', async () => {
    mockedStreamText.mockImplementation(() => ({ text: Promise.resolve(draftJson()) }));
    const world = await World.create({
      name: 'Ember World',
      genre: 'fantasy',
      description: 'A volcanic world',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });

    await ensureWorldMapSeeded(world._id.toString(), { model: {} as never, language: 'en' });
    const seeded = await MapNode.find({ worldId: world._id, playthroughId: null }).sort({ level: 1 }).lean();
    expect(seeded.map((n) => n.name)).toEqual(['Ember Prime', 'Ember Coast']);

    await ensureWorldMapSeeded(world._id.toString(), { model: {} as never, language: 'en' });
    expect(await MapNode.countDocuments({ worldId: world._id, playthroughId: null })).toBe(2);
    expect(mockedStreamText).toHaveBeenCalledTimes(1);
  });

  it('falls back to the deterministic seed when the LLM fails', async () => {
    mockedStreamText.mockImplementation(() => ({ text: Promise.reject(new Error('provider down')) }));
    const world = await World.create({
      name: 'Fallback World',
      genre: 'fantasy',
      description: 'A world',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });

    await ensureWorldMapSeeded(world._id.toString(), { model: {} as never, language: 'en' });
    const seeded = await MapNode.find({ worldId: world._id, playthroughId: null }).sort({ level: 1 }).lean();
    expect(seeded.map((n) => n.tierType)).toEqual(['planet', 'region']);
    expect(seeded[0]?.name).toBe('Fallback World');
  });
});
