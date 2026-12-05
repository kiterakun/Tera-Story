import request from 'supertest';
import { app } from '../../index';
import { registerAndGetAgent } from '../helpers';
import { User } from '../../models/User';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Character } from '../../models/Character';
import { Location } from '../../models/Location';
import { Continent } from '../../models/Continent';
import { Region } from '../../models/Region';

describe('Discover / share / fork', () => {
  let ownerAgent: ReturnType<typeof request.agent>;
  let forkAgent: ReturnType<typeof request.agent>;
  let ownerId: string;
  let forkId: string;
  let worldId: string;
  let playthroughId: string;

  beforeEach(async () => {
    ownerAgent = await registerAndGetAgent({ username: 'owner', email: 'owner@test.com' });
    forkAgent = await registerAndGetAgent({ username: 'forker', email: 'forker@test.com' });
    const owner = await User.findOne({ email: 'owner@test.com' }).orFail();
    const forker = await User.findOne({ email: 'forker@test.com' }).orFail();
    ownerId = String(owner._id);
    forkId = String(forker._id);

    const world = await World.create({
      name: 'Shared World',
      description: 'A world to discover',
      genre: 'fantasy',
      userId: owner._id,
    });
    worldId = String(world._id);

    const continent = await Continent.create({
      worldId: world._id,
      name: 'Mainland',
      terrainType: 'temperate',
      climate: 'mild',
      dominantCulture: 'none',
    });
    const region = await Region.create({
      continentId: continent._id,
      name: 'Greenfields',
      terrainType: 'plains',
      dangerLevel: 2,
    });
    await Continent.updateOne({ _id: continent._id }, { $set: { regions: [region._id] } });

    const pt = await Playthrough.create({
      name: 'Run One',
      worldId: world._id,
      userId: owner._id,
      status: 'active',
    });
    playthroughId = String(pt._id);

    const arc = await Arc.create({ title: 'Arc One', playthroughId: pt._id, arcIndex: 1, status: 'active' });
    await Chapter.create({
      content: 'Once upon a time.',
      arcId: arc._id,
      playthroughId: pt._id,
      chapterIndex: 1,
      status: 'completed',
      choices: [{ text: 'Continue', type: 'continue' }],
    });
    const loc = await Location.create({
      regionId: region._id,
      playthroughId: pt._id,
      name: 'Haven',
      type: 'town',
      status: 'visited',
    });
    await Character.create({
      name: 'Hero',
      role: 'protagonist',
      status: 'active',
      playthroughId: pt._id,
      worldId: world._id,
      userId: owner._id,
    });
    await Playthrough.updateOne({ _id: pt._id }, { $set: { currentLocationId: loc._id } });
  });

  it('blocks sharing a playthrough while its world is private', async () => {
    const res = await ownerAgent.post(`/api/v1/playthroughs/${playthroughId}/share`).send({});
    expect(res.status).toBe(403);
  });

  it('toggles world sharing (public/private) and mints a token', async () => {
    const share = await ownerAgent.post(`/api/worlds/${worldId}/share`).send({});
    expect(share.status).toBe(200);
    expect(share.body.visibility).toBe('public');
    expect(typeof share.body.token).toBe('string');

    const world = await World.findById(worldId).lean();
    expect(world?.visibility).toBe('public');

    const unshare = await ownerAgent.delete(`/api/worlds/${worldId}/share`).send({});
    expect(unshare.status).toBe(200);
    const after = await World.findById(worldId).lean();
    expect(after?.visibility).toBe('private');
  });

  it('lists + searches public worlds and shows shared playthroughs', async () => {
    await ownerAgent.post(`/api/worlds/${worldId}/share`).send({});
    await ownerAgent.post(`/api/v1/playthroughs/${playthroughId}/share`).send({});

    const list = await request(app).get('/api/discover/worlds');
    expect(list.status).toBe(200);
    expect(list.body.worlds.some((w: { _id: string }) => w._id === worldId)).toBe(true);

    const search = await request(app).get('/api/discover/worlds?q=Shared');
    expect(search.body.worlds.length).toBe(1);
    const empty = await request(app).get('/api/discover/worlds?q=doesnotexist');
    expect(empty.body.worlds.length).toBe(0);

    const detail = await request(app).get(`/api/discover/worlds/${worldId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.playthroughs.some((p: { _id: string }) => p._id === playthroughId)).toBe(true);
  });

  it('forks a public world into the caller account (private copy)', async () => {
    await ownerAgent.post(`/api/worlds/${worldId}/share`).send({});
    const res = await forkAgent.post(`/api/discover/worlds/${worldId}/fork`).send({});
    expect(res.status).toBe(201);

    const copy = await World.findById(res.body.worldId).lean();
    expect(String(copy?.userId)).toBe(forkId);
    expect(copy?.visibility).toBe('private');
    expect(copy?.name).toContain('(Fork)');
    // Geography was copied.
    const regions = await Region.find({ continentId: { $in: await Continent.find({ worldId: copy?._id }).distinct('_id') } }).lean();
    expect(regions.length).toBe(1);
  });

  it('forks a shared playthrough with its chapters, characters and locations', async () => {
    await ownerAgent.post(`/api/worlds/${worldId}/share`).send({});
    await ownerAgent.post(`/api/v1/playthroughs/${playthroughId}/share`).send({});

    const res = await forkAgent.post(`/api/discover/playthroughs/${playthroughId}/fork`).send({});
    expect(res.status).toBe(201);

    const newPt = await Playthrough.findById(res.body.playthroughId).lean();
    expect(String(newPt?.userId)).toBe(forkId);
    expect(String(newPt?.worldId)).toBe(res.body.worldId);

    expect(await Chapter.countDocuments({ playthroughId: newPt?._id })).toBe(1);
    expect(await Character.countDocuments({ playthroughId: newPt?._id })).toBe(1);
    const locs = await Location.find({ playthroughId: newPt?._id }).lean();
    expect(locs.length).toBe(1);
    // currentLocationId was remapped to the forked location.
    expect(String(locs[0]?._id)).toBe(String(newPt?.currentLocationId));
  });

  it('requires a share token to fork a playthrough', async () => {
    await ownerAgent.post(`/api/worlds/${worldId}/share`).send({});
    // World is public but the playthrough has no share token yet.
    const res = await forkAgent.post(`/api/discover/playthroughs/${playthroughId}/fork`).send({});
    expect(res.status).toBe(404);
    void ownerId;
  });
});