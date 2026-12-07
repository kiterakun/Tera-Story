import request from 'supertest';
import { vi } from 'vitest';

vi.mock('../../services/imageService', () => ({
  queueImageGeneration: vi.fn(),
}));

import { queueImageGeneration } from '../../services/imageService';

import { app } from '../../index';
import { registerAndGetAgent } from '../helpers';
import { User } from '../../models/User';

describe('Characters routes', () => {
  let agent: ReturnType<typeof request.agent>;
  let playthroughId: string;

  beforeAll(async () => {
    await User.syncIndexes();
  });

  beforeEach(async () => {
    agent = await registerAndGetAgent({ username: 'chartester', email: 'char@test.com' });
    const w = await agent.post('/api/worlds').send({ name: 'CharWorld', genre: 'fantasy', mapScale: 'world' });
    const worldId = w.body.world._id;
    const pt = await agent
      .post(`/api/worlds/${worldId}/playthroughs`)
      .send({ name: 'CharPlaythrough' });
    playthroughId = pt.body.playthrough._id;
  });

  it('POST /api/playthroughs/:playthroughId/characters creates character', async () => {
    vi.mocked(queueImageGeneration).mockClear();
    const res = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({
        name: 'Aragorn', role: 'protagonist', description: 'A ranger from the North',
        appearance: 'Silver-streaked hair, weathered ranger cloak',
      });

    expect(res.status).toBe(201);
    expect(res.body.character).toMatchObject({ name: 'Aragorn', role: 'protagonist' });
    expect(res.body.character._id).toBeDefined();
    // The queued portrait prompt composes description + appearance.
    expect(queueImageGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        description: expect.stringContaining('Silver-streaked hair'),
      }),
      'character',
      res.body.character._id,
      expect.any(String),
      expect.any(String),
    );
  });

  it('POST /api/playthroughs/:playthroughId/characters returns 400 for missing name', async () => {
    const res = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ role: 'npc' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Name is required');
  });

  it('POST /api/playthroughs/:playthroughId/characters returns 400 for invalid role', async () => {
    const res = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ name: 'Gandalf', role: 'invalid-role' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Role must be');
  });

  it('POST /api/playthroughs/:playthroughId/characters returns 404 for nonexistent playthrough', async () => {
    const res = await agent
      .post('/api/playthroughs/aaaaaaaaaaaaaaaaaaaaaaaa/characters')
      .send({ name: 'Ghost', role: 'npc' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Playthrough not found');
  });

  it('POST /api/playthroughs/:playthroughId/characters applies provided dynamicStats', async () => {
    // World editing is locked once a playthrough exists, so set templates at creation.
    const w = await agent.post('/api/worlds').send({
      name: 'StatWorld',
      genre: 'fantasy',
      mapScale: 'world',
      resourceTemplates: [
        { key: 'HP', type: 'pool', defaultValue: 100, max: 100 },
        { key: 'Rank', type: 'enum', options: ['A', 'B', 'C'], defaultValue: 'A' },
        { key: 'Attributes', type: 'object', children: [{ key: 'Strength', type: 'number', defaultValue: 5, min: 0, max: 20 }] },
      ],
    });
    const worldId = w.body.world._id;
    const pt = await agent.post(`/api/worlds/${worldId}/playthroughs`).send({ name: 'StatPlaythrough' });
    const statPlaythroughId = pt.body.playthrough._id;

    const res = await agent
      .post(`/api/playthroughs/${statPlaythroughId}/characters`)
      .send({
        name: 'CustomStatHero',
        role: 'protagonist',
        dynamicStats: [
          { k: 'HP', v: 75, t: 'pool', maxV: 90 },
          { k: 'Rank', v: 'B', t: 'enum' },
          { k: 'Attributes', t: 'object', children: [{ k: 'Strength', v: 15, t: 'number' }] },
        ],
      });

    expect(res.status).toBe(201);
    const stats = res.body.character.dynamicStats as Array<{ k: string; v?: unknown; maxV?: number; children?: Array<{ k: string; v?: unknown }> }>;
    expect(stats.find((s) => s.k === 'HP')).toMatchObject({ v: 75, maxV: 90 });
    expect(stats.find((s) => s.k === 'Rank')).toMatchObject({ v: 'B' });
    const attrs = stats.find((s) => s.k === 'Attributes');
    expect(attrs?.children?.find((c) => c.k === 'Strength')).toMatchObject({ v: 15 });
  });

  it('POST /api/playthroughs/:playthroughId/characters rejects out-of-range provided stats', async () => {
    // World editing is locked once a playthrough exists, so set templates at creation.
    const w = await agent.post('/api/worlds').send({
      name: 'ManaWorld',
      genre: 'fantasy',
      mapScale: 'world',
      resourceTemplates: [{ key: 'Mana', type: 'number', defaultValue: 10, min: 0, max: 50 }],
    });
    const manaPt = await agent.post(`/api/worlds/${w.body.world._id}/playthroughs`).send({ name: 'ManaPlaythrough' });

    const res = await agent
      .post(`/api/playthroughs/${manaPt.body.playthrough._id}/characters`)
      .send({
        name: 'BadStatHero',
        role: 'protagonist',
        dynamicStats: [{ k: 'Mana', v: 999, t: 'number' }],
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/above maximum|maximum/i);
  });

  it('GET /api/playthroughs/:playthroughId/characters lists characters', async () => {
    await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ name: 'Frodo', role: 'protagonist' });

    const res = await agent.get(`/api/playthroughs/${playthroughId}/characters`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.characters)).toBe(true);
    expect(res.body.characters.length).toBe(1);
  });

  it('GET /api/characters/:id returns character by ID', async () => {
    const create = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ name: 'Legolas', role: 'npc' });

    const res = await agent.get(`/api/characters/${create.body.character._id}`);

    expect(res.status).toBe(200);
    expect(res.body.character.name).toBe('Legolas');
  });

  it('GET /api/characters/:id returns 404 for nonexistent character', async () => {
    const res = await agent.get('/api/characters/aaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Character not found');
  });

  it('PUT /api/characters/:id updates character', async () => {
    const create = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ name: 'Gimli', role: 'protagonist' });

    const res = await agent
      .put(`/api/characters/${create.body.character._id}`)
      .send({ name: 'Gimli son of Gloin', description: 'Updated description' });

    expect(res.status).toBe(200);
    expect(res.body.character.name).toBe('Gimli son of Gloin');
  });

  it('POST persists provided movement and defaults the rest', async () => {
    const res = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({
        name: 'Skyrider',
        role: 'protagonist',
        movement: { mode: 'flight', range: 500, unit: 'dặm', costPerKm: 0.5, conditions: 'wind favourable' },
      });

    expect(res.status).toBe(201);
    expect(res.body.character.movement).toMatchObject({
      mode: 'flight',
      range: 500,
      unit: 'dặm',
      costPerKm: 0.5,
      conditions: 'wind favourable',
    });
  });

  it('POST rejects invalid movement with 400', async () => {
    const res = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ name: 'BadMove', role: 'npc', movement: { mode: 'rocket', range: -1 } });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('movement.mode');
  });

  it('PUT /api/characters/:id merges a partial movement patch', async () => {
    const create = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({
        name: 'Walker',
        role: 'protagonist',
        movement: { mode: 'foot', range: 10, unit: 'km' },
      });

    const res = await agent
      .put(`/api/characters/${create.body.character._id}`)
      .send({ movement: { mode: 'teleport', range: 0 } });

    expect(res.status).toBe(200);
    // Untouched fields (unit) are preserved from the existing movement.
    expect(res.body.character.movement).toMatchObject({ mode: 'teleport', range: 0, unit: 'km' });
  });

  it('PUT /api/characters/:id rejects invalid movement with 400', async () => {
    const create = await agent
      .post(`/api/playthroughs/${playthroughId}/characters`)
      .send({ name: 'WalkerTwo', role: 'protagonist' });

    const res = await agent
      .put(`/api/characters/${create.body.character._id}`)
      .send({ movement: { costPerKm: 0 } });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('costPerKm');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get(`/api/playthroughs/${playthroughId}/characters`);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('No token provided');
  });
});
