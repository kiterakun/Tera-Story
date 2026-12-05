import { describe, it, expect, beforeAll } from 'vitest';
import { User } from '../../models/User';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Continent } from '../../models/Continent';
import { Region } from '../../models/Region';
import { Location } from '../../models/Location';
import { buildWorldSnapshot } from '../../services/story/worldSnapshot';

describe('buildWorldSnapshot', () => {
  let playthroughId: string;
  let regionId: string;
  let currentLocationId: string;

  beforeAll(async () => {
    const user = await User.create({
      username: 'snap-user',
      email: 'snap@test.com',
      password: 'password123',
    });
    const world = await World.create({
      name: 'Snapshot World',
      description: 'A world for snapshot tests',
      genre: 'fantasy',
      userId: user._id,
      totalAreaKm2: 1000,
    });

    const continent = await Continent.create({
      worldId: world._id,
      name: 'Mainland',
      terrainType: 'temperate',
      climate: 'mild',
      dominantCulture: 'none',
      areaPercent: 100,
      center: { x: 0.5, y: 0.5 },
    });
    const region = await Region.create({
      continentId: continent._id,
      name: 'Greenfields',
      terrainType: 'plains',
      dangerLevel: 2,
      areaPercent: 100,
      center: { x: 0.5, y: 0.5 },
    });
    regionId = String(region._id);
    await Continent.updateOne({ _id: continent._id }, { $set: { regions: [region._id] } });

    const pt = await Playthrough.create({
      name: 'Run',
      worldId: world._id,
      userId: user._id,
      status: 'active',
    });
    playthroughId = String(pt._id);

    const current = await Location.create({
      regionId: region._id,
      playthroughId: pt._id,
      name: 'Haven',
      type: 'town',
      status: 'known',
      areaPercent: 60,
      pos: { x: 0.4, y: 0.4 },
    });
    currentLocationId = String(current._id);
    await Location.create({
      regionId: region._id,
      playthroughId: pt._id,
      name: 'Hidden Cave',
      type: 'dungeon',
      status: 'undiscovered',
      areaPercent: 40,
      pos: { x: 0.8, y: 0.8 },
    });
    await Playthrough.updateOne({ _id: pt._id }, { $set: { currentLocationId: current._id } });
  });

  it('builds a snapshot with geography, areas and IDs', async () => {
    const snap = await buildWorldSnapshot({
      playthroughId,
      playerChoice: 'Continue',
      language: 'en',
    });

    expect(snap.world.totalAreaKm2).toBe(1000);
    expect(snap.map.currentRegion?.id).toBe(regionId);
    expect(snap.map.currentRegion?.areaKm2).toBe(1000);
    expect(snap.map.continents).toHaveLength(1);
    expect(snap.geography.currentLocation?.id).toBe(currentLocationId);
    expect(snap.geography.currentLocation?.areaKm2).toBe(600);
    expect(snap.geography.undiscoveredCount).toBe(1);
    expect(snap.currentRegionId).toBe(regionId);
  });
});