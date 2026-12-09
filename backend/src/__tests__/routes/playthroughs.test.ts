import request from 'supertest';
import mongoose from 'mongoose';
import { vi } from 'vitest';

vi.mock('../../services/imageService', () => ({
  queueImageGeneration: vi.fn(),
}));

import { app } from '../../index';
import { registerAndGetAgent, minimalWorldPayload } from '../helpers';
import { User } from '../../models/User';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { MapNode } from '../../models/MapNode';

describe('Playthroughs routes', () => {
  let agent: ReturnType<typeof request.agent>;
  let worldId: string;

  beforeAll(async () => {
    await User.syncIndexes();
  });

  beforeEach(async () => {
    agent = await registerAndGetAgent({ username: 'pttester', email: 'pt@test.com' });
    const w = await agent.post('/api/worlds').send({ name: 'PlaythroughWorld', genre: 'fantasy', mapScale: 'world', ...minimalWorldPayload() });
    worldId = w.body.world._id;
  });

  it('POST /api/worlds/:worldId/playthroughs creates playthrough', async () => {
    const res = await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({ name: 'My Adventure' });

    expect(res.status).toBe(201);
    expect(res.body.playthrough).toMatchObject({ name: 'My Adventure' });
    expect(res.body.playthrough._id).toBeDefined();
  });

  it('POST /api/worlds/:worldId/playthroughs returns validation error for missing name', async () => {
    const res = await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/worlds/:worldId/playthroughs returns 404 for nonexistent world', async () => {
    const res = await agent
      .post('/api/worlds/aaaaaaaaaaaaaaaaaaaaaaaa/playthroughs')
      .send({ name: 'Ghost Adventure' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('World not found');
  });

  it('GET /api/worlds/:worldId/playthroughs lists playthroughs', async () => {
    await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({ name: 'Adventure One' });

    const res = await agent.get(`/api/worlds/${worldId}/playthroughs`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.playthroughs)).toBe(true);
    expect(res.body.playthroughs.length).toBe(1);
  });

  it('GET /api/playthroughs/:id returns playthrough by ID', async () => {
    const create = await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({ name: 'Adventure Two' });

    const res = await agent.get(`/api/playthroughs/${create.body.playthrough._id}`);

    expect(res.status).toBe(200);
    expect(res.body.playthrough.name).toBe('Adventure Two');
  });

  it('GET /api/playthroughs/:id returns 404 for nonexistent playthrough', async () => {
    const res = await agent.get('/api/playthroughs/aaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Playthrough not found');
  });

  it('PUT /api/playthroughs/:id updates playthrough', async () => {
    const create = await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({ name: 'Old Name' });

    const res = await agent
      .put(`/api/playthroughs/${create.body.playthrough._id}`)
      .send({ name: 'New Name', status: 'paused' });

    expect(res.status).toBe(200);
    expect(res.body.playthrough.name).toBe('New Name');
    expect(res.body.playthrough.status).toBe('paused');
  });

  it('DELETE /api/playthroughs/:id deletes playthrough', async () => {
    const create = await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({ name: 'To Delete' });

    const res = await agent.delete(`/api/playthroughs/${create.body.playthrough._id}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Playthrough deleted successfully');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get(`/api/worlds/${worldId}/playthroughs`);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('No token provided');
  });
});

describe('Playthrough creation (seed + spawn)', () => {
  let agent: ReturnType<typeof request.agent>;
  let userId: string;

  beforeEach(async () => {
    const email = `spawn-${Date.now()}-${Math.random()}@test.com`;
    agent = await registerAndGetAgent({ username: `spawn${Date.now()}`, email });
    const user = await User.findOne({ email }).orFail();
    userId = String(user._id);
  });

  it('seeds a minimal world map and spawns the player when the world has no nodes', async () => {
    const world = await World.create({
      name: 'Empty World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });

    const res = await agent.post(`/api/worlds/${world._id}/playthroughs`).send({ name: 'First Run' });

    expect(res.status).toBe(201);
    const playthrough = res.body.playthrough;
    expect(playthrough.currentNodeId).toBeTruthy();

    // World skeleton: planet -> region (stops above location), playthroughId null.
    const worldNodes = await MapNode.find({ worldId: world._id, playthroughId: null }).sort({ level: 1 }).lean();
    expect(worldNodes.map((n) => n.tierType)).toEqual(['planet', 'region']);

    // Spawn: a location under the deepest world node, owned by the playthrough.
    const spawn = await MapNode.findById(playthrough.currentNodeId).lean();
    expect(spawn?.tierType).toBe('location');
    expect(String(spawn?.playthroughId)).toBe(String(playthrough._id));
    expect(String(spawn?.parentId)).toBe(String(worldNodes[1]?._id));

    // A second playthrough reuses the seeded skeleton (no duplicate seeding).
    const res2 = await agent.post(`/api/worlds/${world._id}/playthroughs`).send({ name: 'Second Run' });
    expect(res2.status).toBe(201);
    const worldNodesAfter = await MapNode.countDocuments({ worldId: world._id, playthroughId: null });
    expect(worldNodesAfter).toBe(2);
  });

  it('GET /api/map/:worldId/tree returns world-level nodes only by default; ?playthroughId adds that playthroughs nodes', async () => {
    const world = await World.create({
      name: 'Tree Scope World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });

    const resA = await agent.post(`/api/worlds/${world._id}/playthroughs`).send({ name: 'Tree Run A' });
    const resB = await agent.post(`/api/worlds/${world._id}/playthroughs`).send({ name: 'Tree Run B' });
    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    const ptAId = resA.body.playthrough._id as string;
    const spawnA = resA.body.playthrough.currentNodeId as string;
    const spawnB = resB.body.playthrough.currentNodeId as string;

    // Default (map customiser): only the world skeleton, no playthrough locations.
    const tree = await agent.get(`/api/map/${world._id}/tree`);
    expect(tree.status).toBe(200);
    const defaultIds = (tree.body.data.nodes as Array<{ _id: string }>).map((n) => n._id);
    expect(defaultIds).not.toContain(spawnA);
    expect(defaultIds).not.toContain(spawnB);
    expect((tree.body.data.nodes as Array<{ tierType: string }>).map((n) => n.tierType)).toEqual(['planet', 'region']);
    // The world already has playthroughs → map edits are locked server-side.
    expect(tree.body.data.locked).toBe(true);

    // With ?playthroughId: that playthrough's spawn appears, the other's does not.
    const treeA = await agent.get(`/api/map/${world._id}/tree?playthroughId=${ptAId}`);
    expect(treeA.status).toBe(200);
    const idsA = (treeA.body.data.nodes as Array<{ _id: string }>).map((n) => n._id);
    expect(idsA).toContain(spawnA);
    expect(idsA).not.toContain(spawnB);

    // Unknown playthrough in this world is rejected.
    const bogus = await agent.get(
      `/api/map/${world._id}/tree?playthroughId=${new mongoose.Types.ObjectId().toString()}`,
    );
    expect(bogus.status).toBe(404);
  });

  it('GET /api/map/:worldId/tree reports locked=false before any playthrough exists', async () => {
    const world = await World.create({
      name: 'Unlocked Tree World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });

    const tree = await agent.get(`/api/map/${world._id}/tree`);
    expect(tree.status).toBe(200);
    expect(tree.body.data.locked).toBe(false);
  });

  it('POST /api/worlds/:worldId/playthroughs spawns under the safest region of the chosen branch', async () => {
    const w = await agent.post('/api/worlds').send({ name: 'Branch Spawn World', genre: 'fantasy', mapScale: 'planet', ...minimalWorldPayload() });
    const wid = w.body.world._id as string;
    const planet = await MapNode.create({
      worldId: wid, parentId: null, playthroughId: null, level: 2, tierType: 'planet',
      name: 'Prime', description: '', pos: { x: 0.5, y: 0.5 }, area: 510, areaUnit: 'triệu km²', status: 'known',
      mandatory: { climate: 'Temperate', environment: 'Forests', dangerLevel: 2, population: 1000000 },
    });
    const regionMandatory = (dangerLevel: number) => ({
      terrainType: 'Hills', dangerLevel, resources: ['Timber'], controllingFaction: 'Local authorities',
    });
    await MapNode.create({
      worldId: wid, parentId: planet._id, playthroughId: null, level: 3, tierType: 'region',
      name: 'Ashlands', description: '', pos: { x: 0.3, y: 0.3 }, area: 9, areaUnit: 'triệu km²', status: 'known',
      mandatory: regionMandatory(9),
    });
    const safe = await MapNode.create({
      worldId: wid, parentId: planet._id, playthroughId: null, level: 3, tierType: 'region',
      name: 'Safeharbor', description: '', pos: { x: 0.7, y: 0.7 }, area: 4, areaUnit: 'triệu km²', status: 'known',
      mandatory: regionMandatory(2),
    });

    // Anchor = the planet (a node under the world root): system picks the safe region.
    const res = await agent.post(`/api/worlds/${wid}/playthroughs`).send({ name: 'Branch Run', spawnNodeId: planet._id.toString() });
    expect(res.status).toBe(201);
    const spawn = await MapNode.findById(res.body.playthrough.currentNodeId).lean();
    expect(spawn?.tierType).toBe('location');
    expect(spawn?.parentId?.toString()).toBe(safe._id.toString());
  });

  it('POST /api/worlds/:worldId/playthroughs rejects an invalid spawnNodeId without creating a playthrough', async () => {
    const w = await agent.post('/api/worlds').send({ name: 'Invalid Spawn World', genre: 'fantasy', mapScale: 'planet', ...minimalWorldPayload() });
    const wid = w.body.world._id as string;
    const res = await agent
      .post(`/api/worlds/${wid}/playthroughs`)
      .send({ name: 'Nowhere Run', spawnNodeId: new mongoose.Types.ObjectId().toString() });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/does not exist/);
    expect(await Playthrough.countDocuments({ worldId: wid })).toBe(0);
  });

  it('spawns under a region when the picked anchor is the planet above it', async () => {
    const world = await World.create({
      name: 'Anchor Spawn World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });

    const seeded = await agent.post(`/api/worlds/${world._id}/playthroughs`).send({ name: 'Seed Run' });
    expect(seeded.status).toBe(201);
    const planet = await MapNode.findOne({ worldId: world._id, tierType: 'planet' }).orFail();

    const before = await Playthrough.countDocuments({ worldId: world._id });
    const res = await agent
      .post(`/api/worlds/${world._id}/playthroughs`)
      .send({ name: 'Anchored Run', spawnNodeId: String(planet._id) });

    expect(res.status).toBe(201);
    const spawn = await MapNode.findById(res.body.playthrough.currentNodeId).lean();
    expect(spawn?.tierType).toBe('location');
    const parent = await MapNode.findById(spawn?.parentId).lean();
    expect(parent?.tierType).toBe('region');
    const after = await Playthrough.countDocuments({ worldId: world._id });
    expect(after).toBe(before + 1);
  });
});
