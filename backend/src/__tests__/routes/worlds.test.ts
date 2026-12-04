import request from 'supertest';
import { vi } from 'vitest';

vi.mock('../../services/imageService', () => ({
  queueImageGeneration: vi.fn(),
}));

import { app } from '../../index';
import { registerAndGetAgent } from '../helpers';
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
      .send({ name: 'Middle-earth', genre: 'fantasy', description: 'A fantasy realm' });

    expect(res.status).toBe(201);
    expect(res.body.world).toMatchObject({ name: 'Middle-earth', genre: 'fantasy' });
    expect(res.body.world._id).toBeDefined();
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

  it('GET /api/worlds lists user worlds', async () => {
    await agent.post('/api/worlds').send({ name: 'Arda', genre: 'fantasy' });

    const res = await agent.get('/api/worlds');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.worlds)).toBe(true);
    expect(res.body.worlds.length).toBe(1);
    expect(res.body.worlds[0].name).toBe('Arda');
  });

  it('GET /api/worlds/:id returns world by ID', async () => {
    const create = await agent
      .post('/api/worlds')
      .send({ name: 'Narnia', genre: 'fantasy' });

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
      .send({ name: 'Azeroth', genre: 'fantasy' });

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
      .send({ name: 'Cybertron', genre: 'sci-fi' });

    const res = await agent.delete(`/api/worlds/${create.body.world._id}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('World deleted successfully');
  });

  it('DELETE /api/worlds/:id returns 404 for nonexistent world', async () => {
    const res = await agent.delete('/api/worlds/aaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('World not found');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/worlds');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('No token provided');
  });

  it('GET /api/worlds/templates lists quick-start template summaries', async () => {
    const res = await agent.get('/api/worlds/templates');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.templates)).toBe(true);
    expect(res.body.templates.length).toBeGreaterThanOrEqual(20);
    const sample = res.body.templates[0];
    expect(sample).toMatchObject(
      expect.objectContaining({
        id: expect.any(String),
        name: expect.any(String),
        genre: expect.any(String),
      }),
    );
    expect(sample.resourceCount).toBeGreaterThan(0);
  });

  it('GET /api/worlds/templates/:id returns full template detail', async () => {
    const res = await agent.get('/api/worlds/templates/high-fantasy');

    expect(res.status).toBe(200);
    expect(res.body.template).toMatchObject({ id: 'high-fantasy', genre: 'fantasy' });
    expect(res.body.template.resourceTemplates.length).toBeGreaterThan(0);
    expect(res.body.template.specialItemTemplates.length).toBeGreaterThan(0);
    expect(res.body.template.organizationTemplates.length).toBeGreaterThan(0);
  });

  it('GET /api/worlds/templates/:id returns 404 for unknown template', async () => {
    const res = await agent.get('/api/worlds/templates/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('POST /api/worlds/from-template/:id creates a complete world (resources + orgs)', async () => {
    const res = await agent
      .post('/api/worlds/from-template/high-fantasy')
      .send({ name: 'My High Fantasy' });

    expect(res.status).toBe(201);
    expect(res.body.world.genre).toBe('fantasy');
    expect(res.body.world.resourceTemplates.length).toBeGreaterThan(0);
    expect(res.body.world.locationResourceTemplates.length).toBeGreaterThan(0);
    expect(res.body.world.organizationTemplates.length).toBeGreaterThan(0);
    expect(res.body.specialItemTemplates.length).toBeGreaterThan(0);
  });
});
