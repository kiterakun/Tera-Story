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
      expect(defaultAreaUnit('region')).toBe('nghìn km²');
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

    it('does not force depth (a single location node is fine)', async () => {
      const world = await World.create({
        name: 'Shallow',
        genre: 'modern',
        userId: new mongoose.Types.ObjectId(),
        mapScale: 'planet',
      });
      const { nodeIds } = await upsertMapNodes({
        worldId: world._id.toString(),
        nodes: [{ tierType: 'location', name: 'Hanoi', area: 3, areaUnit: 'km²' }],
      });
      expect(nodeIds).toHaveLength(1);
      await MapNode.deleteMany({ worldId: world._id });
      await World.deleteMany({ _id: world._id });
    });
  });
});