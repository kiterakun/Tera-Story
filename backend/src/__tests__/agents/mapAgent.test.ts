import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { addLocation, defaultLocationArea } from '../../agents/mapAgent';
import { Region } from '../../models/Region';
import { Location } from '../../models/Location';

describe('mapAgent location area defaults', () => {
  describe('defaultLocationArea', () => {
    it('returns a non-zero km² magnitude per type', () => {
      expect(defaultLocationArea('town')).toBeGreaterThan(0);
      expect(defaultLocationArea('dungeon')).toBeGreaterThan(0);
      expect(defaultLocationArea('wilderness')).toBeGreaterThan(0);
      expect(defaultLocationArea('ruin')).toBeGreaterThan(0);
      expect(defaultLocationArea('sanctuary')).toBeGreaterThan(0);
      expect(defaultLocationArea('crossroad')).toBeGreaterThan(0);
      expect(defaultLocationArea('unknown-type')).toBeGreaterThan(0);
    });
  });

  describe('addLocation', () => {
    it('defaults to a non-zero area and km² (never the region/world-scale unit)', async () => {
      const region = await Region.create({
        continentId: new mongoose.Types.ObjectId(),
        name: 'Test Region',
        // A world-scale unit that a location must NOT inherit.
        areaUnit: 'năm ánh sáng',
      });

      const loc = await addLocation({
        regionId: region._id.toString(),
        playthroughId: undefined as unknown as string,
        name: 'Millbrook',
        description: 'A quiet town',
        type: 'town',
      });

      expect(loc.area).toBe(defaultLocationArea('town'));
      expect(loc.area).toBeGreaterThan(0);
      expect(loc.areaUnit).toBe('km²');

      await Location.deleteMany({ _id: loc._id });
      await Region.deleteMany({ _id: region._id });
    });

    it('respects an explicit area and areaUnit', async () => {
      const region = await Region.create({
        continentId: new mongoose.Types.ObjectId(),
        name: 'Test Region 2',
        areaUnit: 'năm ánh sáng',
      });

      const loc = await addLocation({
        regionId: region._id.toString(),
        playthroughId: undefined as unknown as string,
        name: 'Sunken Ruins',
        description: 'Old stones',
        type: 'ruin',
        area: 12.5,
        areaUnit: 'ha',
      });

      expect(loc.area).toBe(12.5);
      expect(loc.areaUnit).toBe('ha');

      await Location.deleteMany({ _id: loc._id });
      await Region.deleteMany({ _id: region._id });
    });
  });
});