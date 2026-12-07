import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../../index';
import { registerAndGetAgent } from '../helpers';
import { User } from '../../models/User';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Character } from '../../models/Character';
import { Item } from '../../models/Item';
import { SpecialItem } from '../../models/SpecialItem';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';

const memoryPath = (id: string) => `/api/v1/playthroughs/${id}/memory`;

describe('GET /api/v1/playthroughs/:id/memory', () => {
  beforeAll(async () => {
    await User.syncIndexes();
    await World.syncIndexes();
    await Playthrough.syncIndexes();
  });

  async function createScenario(email = 'memory@test.com') {
    const agent = await registerAndGetAgent({ username: email.split('@')[0], email });
    const user = await User.findOne({ email }).orFail();
    const world = await World.create({ mapScale: 'world',
      name: 'Memory World',
      description: 'A world for the memory inspector',
      genre: 'fantasy',
      userId: user._id,
      resourceTemplates: [{ key: 'HP', type: 'pool', displayFormat: '{v} HP' }],
    });
    const playthrough = await Playthrough.create({
      name: 'Memory Tale',
      worldId: world._id,
      userId: user._id,
    });
    return { agent, user, world, playthrough };
  }

  it('returns items and special items (which have no userId field)', async () => {
    const { agent, playthrough } = await createScenario();

    // Items/special items are scoped by playthroughId only — no userId. The old
    // endpoint filtered by userId and therefore never returned them.
    await Item.create({ name: 'Sword of Memory', rarity: 'rare', playthroughId: playthrough._id });
    await SpecialItem.create({
      name: 'Ember',
      category: 'abilities',
      playthroughId: playthrough._id,
    });

    const res = await agent.get(memoryPath(String(playthrough._id)));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    const data = res.body.data;
    expect(data.items).toHaveLength(1);
    expect(data.items[0].name).toBe('Sword of Memory');
    expect(data.specialItems).toHaveLength(1);
    expect(data.specialItems[0].name).toBe('Ember');
  });

  it('returns world resource templates, arcs and chapters', async () => {
    const { agent, user, world, playthrough } = await createScenario('memory2@test.com');

    const arc = await Arc.create({
      title: 'Arc One',
      summary: 'The beginning',
      playthroughId: playthrough._id,
      arcIndex: 0,
      status: 'active',
    });
    await Chapter.create({
      arcId: arc._id,
      playthroughId: playthrough._id,
      chapterIndex: 0,
      status: 'completed',
      toolsStatus: 'completed',
      content: 'Once upon a time.',
      metadata: { contextTokens: 4321, generatedAt: new Date() },
    });
    await Character.create({
      name: 'Hero',
      role: 'protagonist',
      playthroughId: playthrough._id,
      worldId: world._id,
      userId: user._id,
      dynamicStats: [{ k: 'HP', v: 100, t: 'pool', maxV: 100 }],
    });

    const res = await agent.get(memoryPath(String(playthrough._id)));

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.world.name).toBe('Memory World');
    expect(data.world.resourceTemplates[0].key).toBe('HP');
    expect(data.arcs).toHaveLength(1);
    expect(data.arcs[0].chapterCount).toBe(1);
    expect(data.currentArc.arcIndex).toBe(0);
    expect(data.chapters).toHaveLength(1);
    expect(data.chapters[0].contextTokens).toBe(4321);
    expect(data.characters[0].name).toBe('Hero');
    expect(data.characters[0].dynamicStats[0].k).toBe('HP');
  });

  it('returns 401 without auth', async () => {
    const res = await request(app).get(memoryPath(String(new mongoose.Types.ObjectId())));
    expect(res.status).toBe(401);
  });

  it('returns 404 for a non-existent playthrough', async () => {
    const { agent } = await createScenario('memory3@test.com');
    const res = await agent.get(memoryPath(String(new mongoose.Types.ObjectId())));
    expect(res.status).toBe(404);
  });

  it('returns 404 for another user\'s playthrough', async () => {
    const { playthrough } = await createScenario('owner-memory@test.com');
    const otherAgent = await registerAndGetAgent({
      username: 'othermemory',
      email: 'other-memory@test.com',
    });
    const res = await otherAgent.get(memoryPath(String(playthrough._id)));
    expect(res.status).toBe(404);
  });
});