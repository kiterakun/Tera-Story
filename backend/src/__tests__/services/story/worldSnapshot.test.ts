import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { buildWorldSnapshot } from '../../../services/story/worldSnapshot';
import { MapNode } from '../../../models/MapNode';
import { Playthrough } from '../../../models/Playthrough';
import { World } from '../../../models/World';

describe('buildWorldSnapshot map scope', () => {
  it('includes world-level nodes and the current playthrough nodes only — never another playthroughs', async () => {
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({
      name: 'Scoped World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });

    const planet = await MapNode.create({
      worldId: world._id,
      parentId: null,
      playthroughId: null,
      level: 2,
      tierType: 'planet',
      name: 'Scoped Planet',
      pos: { x: 0.5, y: 0.5 },
    });
    const region = await MapNode.create({
      worldId: world._id,
      parentId: planet._id,
      playthroughId: null,
      level: 3,
      tierType: 'region',
      name: 'Scoped Region',
      pos: { x: 0.5, y: 0.5 },
    });

    const ptA = await Playthrough.create({ name: 'Run A', worldId: world._id, userId });
    const ptB = await Playthrough.create({ name: 'Run B', worldId: world._id, userId });

    const locA = await MapNode.create({
      worldId: world._id,
      parentId: region._id,
      playthroughId: ptA._id,
      level: 4,
      tierType: 'location',
      name: 'Alpha Camp',
      pos: { x: 0.4, y: 0.4 },
    });
    const locB = await MapNode.create({
      worldId: world._id,
      parentId: region._id,
      playthroughId: ptB._id,
      level: 4,
      tierType: 'location',
      name: 'Beta Camp',
      pos: { x: 0.6, y: 0.6 },
    });
    await Playthrough.findByIdAndUpdate(ptA._id, { $set: { currentNodeId: locA._id } });
    await Playthrough.findByIdAndUpdate(ptB._id, { $set: { currentNodeId: locB._id } });

    const snapA = await buildWorldSnapshot({
      playthroughId: ptA._id.toString(),
      playerChoice: 'go on',
      language: 'en',
    });
    const idsA = snapA.mapTree.nodes.map((n) => n.id);
    expect(idsA).toContain(planet._id.toString());
    expect(idsA).toContain(region._id.toString());
    expect(idsA).toContain(locA._id.toString());
    expect(idsA).not.toContain(locB._id.toString());
    expect(snapA.mapTree.currentNodeId).toBe(locA._id.toString());
    expect(snapA.movement?.reachable.map((r) => r.id)).not.toContain(locB._id.toString());

    // Symmetric: B's snapshot must not see A's location either.
    const snapB = await buildWorldSnapshot({
      playthroughId: ptB._id.toString(),
      playerChoice: 'go on',
      language: 'en',
    });
    const idsB = snapB.mapTree.nodes.map((n) => n.id);
    expect(idsB).toContain(locB._id.toString());
    expect(idsB).not.toContain(locA._id.toString());
  });
});
