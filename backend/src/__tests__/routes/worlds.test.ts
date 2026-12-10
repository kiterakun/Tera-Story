import request from 'supertest';
import { vi } from 'vitest';

vi.mock('../../services/imageService', () => ({
  queueImageGeneration: vi.fn(),
}));

import { app } from '../../index';
import { registerAndGetAgent, minimalWorldPayload } from '../helpers';
import { User } from '../../models/User';

describe('Worlds routes', () => {
  let agent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    await User.syncIndexes();
  });

  beforeEach(async () => {
    agent = await registerAndGetAgent({ username: 'worldtester', email: 'world@test.com' });
  });

  it('POST /api/worlds creates a world', async () => {
    const res = await agent
      .post('/api/worlds')
      .send({ name: 'Middle-earth', genre: 'fantasy', mapScale: 'world', description: 'A fantasy realm', ...minimalWorldPayload() });

    expect(res.status).toBe(201);
    expect(res.body.world).toMatchObject({ name: 'Middle-earth', genre: 'fantasy' });
    expect(res.body.world._id).toBeDefined();
  });

  it('POST /api/worlds accepts a string defaultValue for text templates (AI-generated worlds)', async () => {
    const res = await agent
      .post('/api/worlds')
      .send({
        name: 'Text Defaults',
        genre: 'fantasy',
        mapScale: 'world',
        resourceTemplates: [
          { key: 'Chức Danh', type: 'text', defaultValue: 'Lữ khách' },
          {
            key: 'Trang Bị',
            type: 'object',
            children: [{ key: 'Vũ Khí', type: 'text', defaultValue: 'Kiếm gỗ' }],
          },
        ],
        organizationTemplates: [
          {
            type: 'Guild',
            defaultStats: [{ key: 'Khẩu hiệu', type: 'text', defaultValue: 'Công bằng' }],
          },
        ],
        specialItemTemplates: [
          { category: 'Technique', description: 'Test techniques', fields: [{ name: 'Power', type: 'number', required: true }] },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.world.resourceTemplates[0]).toMatchObject({ key: 'Chức Danh', type: 'text', defaultValue: 'Lữ khách' });
  });

  it('POST /api/worlds returns validation error for missing name', async () => {
    const res = await agent
      .post('/api/worlds')
      .send({ genre: 'fantasy' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/worlds returns validation error for invalid genre', async () => {
    const res = await agent
      .post('/api/worlds')
      .send({ name: 'Test World', genre: 'invalid-genre' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/worlds returns validation error for missing mapScale (required)', async () => {
    const res = await agent
      .post('/api/worlds')
      .send({ name: 'Scaleless', genre: 'fantasy' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('POST /api/worlds rejects unusable special-item templates (enum without options, duplicate fields, blank category)', async () => {
    const base = { name: 'BadTemplates', genre: 'fantasy', mapScale: 'world' };

    const enumWithoutOptions = await agent.post('/api/worlds').send({
      ...base,
      ...minimalWorldPayload(),
      specialItemTemplates: [{ category: 'Technique', fields: [{ name: 'Rank', type: 'enum' }] }],
    });
    expect(enumWithoutOptions.status).toBe(400);

    const duplicateFields = await agent.post('/api/worlds').send({
      ...base,
      ...minimalWorldPayload(),
      specialItemTemplates: [{
        category: 'Technique',
        fields: [
          { name: 'Power', type: 'number' },
          { name: 'Power', type: 'text' },
        ],
      }],
    });
    expect(duplicateFields.status).toBe(400);

    const blankCategory = await agent.post('/api/worlds').send({
      ...base,
      ...minimalWorldPayload(),
      specialItemTemplates: [{ category: '   ', fields: [] }],
    });
    expect(blankCategory.status).toBe(400);
  });

  it('GET /api/worlds lists user worlds', async () => {
    await agent.post('/api/worlds').send({ name: 'Arda', genre: 'fantasy', mapScale: 'world', ...minimalWorldPayload() });

    const res = await agent.get('/api/worlds');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.worlds)).toBe(true);
    expect(res.body.worlds.length).toBe(1);
    expect(res.body.worlds[0].name).toBe('Arda');
  });

  it('GET /api/worlds/:id returns world by ID', async () => {
    const create = await agent
      .post('/api/worlds')
      .send({ name: 'Narnia', genre: 'fantasy', mapScale: 'world', ...minimalWorldPayload() });

    const res = await agent.get(`/api/worlds/${create.body.world._id}`);

    expect(res.status).toBe(200);
    expect(res.body.world.name).toBe('Narnia');
  });

  it('GET /api/worlds/:id returns 404 for nonexistent world', async () => {
    const res = await agent.get('/api/worlds/aaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('World not found');
  });

  it('PUT /api/worlds/:id updates world', async () => {
    const create = await agent
      .post('/api/worlds')
      .send({ name: 'Azeroth', genre: 'fantasy', mapScale: 'world', ...minimalWorldPayload() });

    const res = await agent
      .put(`/api/worlds/${create.body.world._id}`)
      .send({ name: 'Updated Azeroth' });

    expect(res.status).toBe(200);
    expect(res.body.world.name).toBe('Updated Azeroth');
  });

  it('PUT /api/worlds/:id returns 404 for nonexistent world', async () => {
    const res = await agent
      .put('/api/worlds/aaaaaaaaaaaaaaaaaaaaaaaa')
      .send({ name: 'Ghost' });

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('World not found');
  });

  it('DELETE /api/worlds/:id deletes world', async () => {
    const create = await agent
      .post('/api/worlds')
      .send({ name: 'Cybertron', genre: 'sci-fi', mapScale: 'world', ...minimalWorldPayload() });

    const res = await agent.delete(`/api/worlds/${create.body.world._id}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('World deleted successfully');
  });

  it('DELETE /api/worlds/:id returns 404 for nonexistent world', async () => {
    const res = await agent.delete('/api/worlds/aaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('World not found');
  });

  it('POST /api/worlds rejects a world missing any template kind (all three are mandatory)', async () => {
    const base = { name: 'HalfBaked', genre: 'fantasy', mapScale: 'world' };
    const variants: Array<Record<string, unknown>> = [
      { ...base, ...minimalWorldPayload(), resourceTemplates: [] },
      { ...base, ...minimalWorldPayload(), organizationTemplates: [] },
      { ...base, ...minimalWorldPayload(), specialItemTemplates: [] },
      { ...base }, // nothing at all
    ];
    for (const body of variants) {
      const res = await agent.post('/api/worlds').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    }
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/worlds');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('No token provided');
  });

  // The built-in template catalogue is temporarily empty (new templates will
  // be added later) — the endpoints stay live and report an empty list / 404.
  it('GET /api/worlds/templates lists quick-start template summaries (catalogue temporarily empty)', async () => {
    const res = await agent.get('/api/worlds/templates');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.templates)).toBe(true);
    expect(res.body.templates).toHaveLength(0);
  });

  it('GET /api/worlds/templates/:id returns 404 while the catalogue is empty', async () => {
    const res = await agent.get('/api/worlds/templates/high-fantasy');

    expect(res.status).toBe(404);
  });

  it('GET /api/worlds/templates/:id returns 404 for unknown template', async () => {
    const res = await agent.get('/api/worlds/templates/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('POST /api/worlds/from-template/:id returns 404 while the catalogue is empty', async () => {
    const res = await agent
      .post('/api/worlds/from-template/high-fantasy')
      .send({ name: 'My High Fantasy' });

    expect(res.status).toBe(404);
  });
});
