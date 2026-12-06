import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { upsertMapNodes, defaultMandatory, defaultAreaUnit } from '../../agents/mapAgent';
import { MapNode } from '../../models/MapNode';
import { World } from '../../models/World';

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
            area: 1e9,
            areaUnit: 'tỷ km²',
            children: [
              {
                tierType: 'planet',
                name: 'Elaria',
                area: 1e6,
                areaUnit: 'triệu km²',
                children: [{ tierType: 'region', name: 'North Reach', area: 1000, areaUnit: 'nghìn km²' }],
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
      expect(worldNode.parentId).toBeNull();
      expect(planetNode.parentId?.toString()).toBe(worldNode._id.toString());
      expect(regionNode.parentId?.toString()).toBe(planetNode._id.toString());
      // Parent/child travel edges are symmetric.
      expect(worldNode.connectedNodeIds.map((id) => id.toString())).toContain(planetNode._id.toString());
      expect(planetNode.connectedNodeIds.map((id) => id.toString())).toContain(worldNode._id.toString());
      // Mandatory is filled and locked; area unit defaults applied.
      expect(worldNode.mandatory).toBeDefined();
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
        nodes: [{ tierType: 'planet', name: 'Terra', area: 1, areaUnit: 'tỷ km²' }],
      });
      expect(nodeIds).toHaveLength(1);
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
            children: [{ tierType: 'region', name: 'Eurasia', area: 5e7, areaUnit: 'triệu km²' }],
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
  });
});

describe('mapAgent tier barrier', () => {
  it('rejects creating a node above the world top tier', async () => {
    const world = await World.create({
      name: 'P',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(),
      mapScale: 'planet',
    });
    await expect(
      upsertMapNodes({ worldId: world._id.toString(), nodes: [{ parentId: null, tierType: 'world', name: 'X' }] }),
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
      upsertMapNodes({ worldId: world._id.toString(), nodes: [{ parentId: null, tierType: 'location', name: 'X' }] }),
    ).rejects.toThrow(/root node must be the top tier/);
    await World.deleteMany({ _id: world._id });
  });

  it('rejects skipping a tier (location under a planet)', async () => {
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
    });
    await expect(
      upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [{ parentId: top._id.toString(), tierType: 'location', name: 'X' }],
      }),
    ).rejects.toThrow(/exactly one tier below its parent/);
    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });

  it('accepts a valid top -> region -> location chain', async () => {
    const world = await World.create({
      name: 'P',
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
          name: 'P',
          children: [{ tierType: 'region', name: 'R', children: [{ tierType: 'location', name: 'L' }] }],
        },
      ],
    });
    expect(nodeIds).toHaveLength(3);
    await MapNode.deleteMany({ worldId: world._id });
    await World.deleteMany({ _id: world._id });
  });
});