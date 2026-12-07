import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import {
  upsertMapNodes,
  ensureWorldMapSeeded,
  defaultMandatory,
  defaultAreaUnit,
  normalizeStatKey,
} from '../../agents/mapAgent';
import { MapNode } from '../../models/MapNode';
import { World } from '../../models/World';

const planetMandatory = {
  climate: 'Temperate',
  environment: 'Plains and coasts',
  dangerLevel: 3,
  population: 1000000,
};
const regionMandatory = {
  terrainType: 'Highlands',
  dangerLevel: 2,
  resources: ['Timber'],
  controllingFaction: 'Northern Alliance',
};
const locationMandatory = { type: 'Town', population: 500, defense: 10, leader: 'Mayor Ana' };

describe('mapAgent multiverse', () => {
  describe('defaults', () => {
    it('provides locked mandatory metrics per tier (no area/pos/name)', () => {
      expect(defaultMandatory('location')).toMatchObject({ population: 0, defense: 0 });
      expect(defaultMandatory('region')).toHaveProperty('controllingFaction');
      expect(defaultMandatory('multiverse')).toEqual({});
      // Mandatory must not duplicate the common fields the system owns.
      expect(defaultMandatory('planet')).not.toHaveProperty('area');
      expect(defaultMandatory('planet')).not.toHaveProperty('pos');
    });

    it('uses a small unit ladder (km² at location)', () => {
      expect(defaultAreaUnit('location')).toBe('km²');
      expect(defaultAreaUnit('region')).toBe('triệu km²');
      expect(defaultAreaUnit('super-continent')).toBe('tỷ km²');
      expect(defaultAreaUnit('planet')).toBe('tỷ km²');
      expect(defaultAreaUnit('multiverse')).toBe('năm ánh sáng');
    });

    it('normalizes snake_case stat keys to readable labels', () => {
      expect(normalizeStatKey('kỷ_nguyên')).toBe('Kỷ nguyên');
      expect(normalizeStatKey('mức_đe_dọa')).toBe('Mức đe dọa');
      expect(normalizeStatKey('  danger_level ')).toBe('Danger level');
      expect(normalizeStatKey('Địa hình')).toBe('Địa hình');
    });
  });

  describe('upsertMapNodes', () => {
    it('creates a node tree in one call and wires parent/child edges', async () => {
      const world = await World.create({
        name: 'Test World',
        genre: 'fantasy',
        userId: new mongoose.Types.ObjectId(),
        mapScale: 'world',
      });

      const { nodeIds } = await upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [
          {
            tierType: 'world',
            name: 'Aether',
            // Unbounded tier: area must be stripped, never persisted.
            area: 1e9,
            areaUnit: 'tỷ km²',
            children: [
              {
                tierType: 'planet',
                name: 'Elaria',
                area: 510,
                areaUnit: 'triệu km²',
                mandatory: planetMandatory,
                dynamicStats: [{ k: 'mức_đe_dọa', v: 3, t: 'number' }],
                children: [
                  {
                    tierType: 'region',
                    name: 'North Reach',
                    area: 1000,
                    areaUnit: 'nghìn km²',
                    mandatory: regionMandatory,
                  },
                ],
              },
            ],
          },
        ],
      });

      expect(nodeIds).toHaveLength(3);
      const all = await MapNode.find({ worldId: world._id });
      expect(all).toHaveLength(3);

      const worldNode = all.find((n) => n.tierType === 'world')!;
      const planetNode = all.find((n) => n.tierType === 'planet')!;
      const regionNode = all.find((n) => n.tierType === 'region')!;

      expect(worldNode.level).toBe(1); // absolute tier index: world = 1
      expect(worldNode.status).toBe('undiscovered'); // world geography starts undiscovered
      expect(worldNode.parentId).toBeNull();
      expect(worldNode.area).toBeUndefined(); // unbounded top tier carries no area
      expect(planetNode.parentId?.toString()).toBe(worldNode._id.toString());
      expect(regionNode.parentId?.toString()).toBe(planetNode._id.toString());
      // Parent/child travel edges are symmetric.
      expect(worldNode.connectedNodeIds.map((id) => id.toString())).toContain(planetNode._id.toString());
      expect(planetNode.connectedNodeIds.map((id) => id.toString())).toContain(regionNode._id.toString());
      // Mandatory is stored verbatim; snake_case stat keys are normalised.
      expect(planetNode.mandatory).toMatchObject(planetMandatory);
      expect(planetNode.dynamicStats[0]?.k).toBe('Mức đe dọa');
      expect(regionNode.areaUnit).toBe('nghìn km²');

      await MapNode.deleteMany({ worldId: world._id });
      await World.deleteMany({ _id: world._id });
    });

    it('creates a single top-tier node without forcing depth', async () => {
      const world = await World.create({
        name: 'Shallow',
        genre: 'modern',
        userId: new mongoose.Types.ObjectId(),
        mapScale: 'planet',
      });
      const { nodeIds } = await upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [{ tierType: 'planet', name: 'Terra', area: 1, areaUnit: 'tỷ km²', mandatory: planetMandatory }],
      });
      expect(nodeIds).toHaveLength(1);
      await MapNode.deleteMany({ worldId: world._id });
      await World.deleteMany({ _id: world._id });
    });

    it('wires a symmetric travel edge to the parent for nodes created by parentId', async () => {
      const world = await World.create({
        name: 'Wired',
        genre: 'fantasy',
        userId: new mongoose.Types.ObjectId(),
        mapScale: 'planet',
      });
      const { nodeIds } = await upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [
          {
            tierType: 'planet',
            name: 'Wired Planet',
            area: 510,
            areaUnit: 'triệu km²',
            mandatory: planetMandatory,
            children: [
              { tierType: 'region', name: 'Wired Region', area: 10, areaUnit: 'nghìn km²', mandatory: regionMandatory },
            ],
          },
        ],
      });
      const region = await MapNode.findById(nodeIds[1]).orFail();

      // A later, separate upsert attaching a location under the existing region.
      const playthroughId = new mongoose.Types.ObjectId().toString();
      const { nodeIds: locIds } = await upsertMapNodes({
        worldId: world._id.toString(),
        playthroughId,
        nodes: [
          {
            tierType: 'location',
            name: 'Wired Village',
            parentId: region._id.toString(),
            mandatory: locationMandatory,
          },
        ],
      });

      const village = await MapNode.findById(locIds[0]).orFail();
      expect(village.connectedNodeIds.map((id) => id.toString())).toContain(region._id.toString());
      const regionAfter = await MapNode.findById(region._id).orFail();
      expect(regionAfter.connectedNodeIds.map((id) => id.toString())).toContain(village._id.toString());

      await MapNode.deleteMany({ worldId: world._id });
      await World.deleteMany({ _id: world._id });
    });

    it('creates a super-continent (same level as planet) with area', async () => {
      const world = await World.create({
        name: 'Super',
        genre: 'fantasy',
        userId: new mongoose.Types.ObjectId(),
        mapScale: 'super-continent',
      });
      const { nodeIds } = await upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [
          {
            tierType: 'super-continent',
            name: 'Pangaea',
            area: 2e8,
            areaUnit: 'tỷ km²',
            mandatory: planetMandatory,
            children: [
              { tierType: 'region', name: 'Eurasia', area: 5e7, areaUnit: 'triệu km²', mandatory: regionMandatory },
            ],
          },
        ],
      });
      expect(nodeIds).toHaveLength(2);
      const all = await MapNode.find({ worldId: world._id });
      const sc = all.find((n) => n.tierType === 'super-continent')!;
      const region = all.find((n) => n.tierType === 'region')!;
      expect(sc.level).toBe(2); // super-continent shares the planet level
      expect(sc.area).toBe(2e8);
      expect(region.parentId?.toString()).toBe(sc._id.toString());
      await MapNode.deleteMany({ worldId: world._id });
      await World.deleteMany({ _id: world._id });
    });

    it('rejects a node whose mandatory metrics are missing or blank', async () => {
      const world = await World.create({
        name: 'Strict',
        genre: 'fantasy',
        userId: new mongoose.Types.ObjectId(),
        mapScale: 'planet',
      });
      await expect(
        upsertMapNodes({ worldId: world._id.toString(), nodes: [{ tierType: 'planet', name: 'NoMetrics' }] }),
      ).rejects.toThrow(/requires mandatory metrics/);
      await expect(
        upsertMapNodes({
          worldId: world._id.toString(),
          nodes: [
            {
              tierType: 'planet',
              name: 'BlankClimate',
              mandatory: { ...planetMandatory, climate: '   ' },
            },
          ],
        }),
      ).rejects.toThrow(/must not be empty/);
      await World.deleteMany({ _id: world._id });
    });
  });
});

describe('mapAgent tier barrier', () => {
  it('requires mapScale on the world', async () => {
    await expect(
      World.create({ name: 'NoScale', genre: 'fantasy', userId: new mongoose.Types.ObjectId() }),
    ).rejects.toThrow(/mapScale/);
  });

  it('rejects creating a node above the world top tier', async () => {
    const world = await World.create({
      name: 'P',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    await expect(
      upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [{ parentId: null, tierType: 'world', name: 'X' }],
      }),
    ).rejects.toThrow(/above the world top tier/);
    await World.deleteMany({ _id: world._id });
  });

  it('rejects a non-top root node', async () => {
    const world = await World.create({
      name: 'P',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    await expect(
      upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [{ parentId: null, tierType: 'region', name: 'X', mandatory: regionMandatory }],
      }),
    ).rejects.toThrow(/root node must be the top tier/);
    await World.deleteMany({ _id: world._id });
  });

  it('rejects skipping a tier (location under a planet, playthrough-scoped)', async () => {
    const world = await World.create({
      name: 'P',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    const top = await MapNode.create({
      worldId: world._id,
      parentId: null,
      level: 2,
      tierType: 'planet',
      name: 'P',
      areaUnit: 'tỷ km²',
      mandatory: planetMandatory,
    });
    await expect(
      upsertMapNodes({
        worldId: world._id.toString(),
        playthroughId: new mongoose.Types.ObjectId().toString(),
        nodes: [{ parentId: top._id.toString(), tierType: 'location', name: 'X', mandatory: locationMandatory }],
      }),
    ).rejects.toThrow(/exactly one tier below its parent/);
    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });

  it('rejects location nodes at world level (shared skeleton stops above location)', async () => {
    const world = await World.create({
      name: 'NoLoc',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    await expect(
      upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [
          {
            parentId: null,
            tierType: 'planet',
            name: 'P',
            mandatory: planetMandatory,
            children: [
              {
                tierType: 'region',
                name: 'R',
                mandatory: regionMandatory,
                children: [{ tierType: 'location', name: 'L', mandatory: locationMandatory }],
              },
            ],
          },
        ],
      }),
    ).rejects.toThrow(/World-level map nodes cannot be `location` tier/);
    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });

  it('accepts a valid top -> region -> location chain inside a playthrough', async () => {
    const world = await World.create({
      name: 'P',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    const { nodeIds } = await upsertMapNodes({
      worldId: world._id.toString(),
      playthroughId: new mongoose.Types.ObjectId().toString(),
      nodes: [
        {
          parentId: null,
          tierType: 'planet',
          name: 'P',
          mandatory: planetMandatory,
          children: [
            {
              tierType: 'region',
              name: 'R',
              mandatory: regionMandatory,
              children: [{ tierType: 'location', name: 'L', mandatory: locationMandatory }],
            },
          ],
        },
      ],
    });
    expect(nodeIds).toHaveLength(3);
    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });
});

describe('upsertMapNodes update-by-id + collectErrors', () => {
  it('updates an existing node by id and merges dynamicStats by key', async () => {
    const world = await World.create({
      name: 'UpdWorld',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    const { nodeIds } = await upsertMapNodes({
      worldId: world._id.toString(),
      nodes: [
        {
          parentId: null,
          tierType: 'planet',
          name: 'Terra',
          mandatory: planetMandatory,
          dynamicStats: [
            { k: 'Mana', v: 10, t: 'number' },
            { k: 'Tech', v: 5, t: 'number' },
          ],
        },
      ],
    });
    const id = nodeIds[0]!;

    const res = await upsertMapNodes({
      worldId: world._id.toString(),
      nodes: [
        {
          id,
          tierType: 'planet',
          name: 'Terra Prime',
          dynamicStats: [{ k: 'Mana', v: 99, t: 'number' }],
        },
      ],
    });

    expect(res.errors).toEqual([]);
    const saved = await MapNode.findById(id).lean();
    expect(saved?.name).toBe('Terra Prime');
    // Mana replaced, Tech preserved (no wholesale array replacement).
    expect(saved?.dynamicStats).toMatchObject([
      { k: 'Mana', v: 99 },
      { k: 'Tech', v: 5 },
    ]);
    expect(await MapNode.countDocuments({ worldId: world._id })).toBe(1);

    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });

  it('collectErrors rolls back a failing tree but keeps sibling successes', async () => {
    const world = await World.create({
      name: 'CollectWorld',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    const res = await upsertMapNodes({
      worldId: world._id.toString(),
      collectErrors: true,
      nodes: [
        {
          parentId: null,
          tierType: 'planet',
          name: 'Good',
          mandatory: planetMandatory,
          children: [
            { tierType: 'region', name: 'BadChild', mandatory: { terrainType: 'X' } },
          ],
        },
        {
          parentId: null,
          tierType: 'planet',
          name: 'BadRoot',
          // missing mandatory entirely
        },
      ],
    });

    expect(res.nodeIds).toHaveLength(0);
    expect(res.errors.map((e) => e.name)).toEqual(['Good', 'BadRoot']);
    // The valid parent of the failing child must have been rolled back too.
    expect(await MapNode.countDocuments({ worldId: world._id })).toBe(0);

    await World.deleteMany({ _id: world._id });
  });
});

describe('ensureWorldMapSeeded', () => {
  it('seeds a minimal skeleton stopping above location, and is idempotent', async () => {
    const world = await World.create({
      name: 'Seeded',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });

    await ensureWorldMapSeeded(world._id.toString());
    const seeded = await MapNode.find({ worldId: world._id, playthroughId: null }).sort({ level: 1 }).lean();
    expect(seeded.map((n) => n.tierType)).toEqual(['planet', 'region']);
    expect(seeded.every((n) => n.tierType !== 'location')).toBe(true);
    expect(seeded[0]?.mandatory).toMatchObject({ climate: expect.any(String) });
    expect(seeded[1]?.parentId?.toString()).toBe(seeded[0]?._id.toString());

    await ensureWorldMapSeeded(world._id.toString());
    const afterSecond = await MapNode.countDocuments({ worldId: world._id, playthroughId: null });
    expect(afterSecond).toBe(2);

    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });
});
