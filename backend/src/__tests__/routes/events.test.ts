import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../../index';

/**
 * Route-ordering regression test.
 *
 * `GET /api/events/user` (user-level SSE) must be matched by the user-level
 * handler, NOT by the `GET /api/events/:playthroughId` handler with
 * `playthroughId="user"`. Express matches routes in registration order, so
 * `/user` must be registered before `/:playthroughId`. This test guards that
 * invariant: an unauthenticated request to `/api/events/user` must return 401
 * (from the user-level handler's "No token provided"), not 400 (from the
 * playthrough handler's "Missing playthroughId" — which would only fire if
 * `/user` were swallowed by `/:playthroughId` first).
 */
describe('Events route ordering', () => {
  it('GET /api/events/user hits the user-level handler, not /:playthroughId', async () => {
    const res = await request(app).get('/api/events/user');
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/No token/i);
  });

  it('GET /api/events/<id> without token still returns 401 from the playthrough handler', async () => {
    const res = await request(app).get('/api/events/507f1f77bcf86cd799439011');
    // The playthrough handler requires a token too; without one it returns 401.
    expect(res.status).toBe(401);
  });
});