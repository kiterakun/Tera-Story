import request from 'supertest';
import { app } from '../index';

/**
 * Register a test user via the API and return a supertest agent
 * with the auth cookie automatically stored for subsequent requests.
 */
export async function registerAndGetAgent(userData?: {
  username?: string;
  email?: string;
  password?: string;
}) {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({
    username: userData?.username || 'testuser',
    email: userData?.email || 'testuser@example.com',
    password: userData?.password || 'password123',
  });
  return agent;
}

/**
 * Minimal payload satisfying the world-creation rule "all three template
 * kinds present (≥1 each)". Spread into POST /api/worlds bodies in tests:
 *   .send({ name: 'X', genre: 'fantasy', mapScale: 'world', ...minimalWorldPayload() })
 * Override any kind by setting it AFTER the spread.
 */
export function minimalWorldPayload(): Record<string, unknown> {
  return {
    resourceTemplates: [
      { key: 'Sinh lực', type: 'pool', min: 0, max: 1000, defaultValue: 100 },
      { key: 'Sức mạnh', type: 'number', min: 0, max: 100, defaultValue: 10 },
    ],
    organizationTemplates: [
      {
        type: 'guild',
        description: 'Test guild',
        defaultStats: [{ key: 'Ảnh hưởng', type: 'number', min: 0, max: 100, defaultValue: 10 }],
      },
    ],
    specialItemTemplates: [
      { category: 'Technique', description: 'Test techniques', fields: [{ name: 'Power', type: 'number', required: true }] },
    ],
  };
}

/**
 * Login and get an agent with auth cookie.
 */
export async function loginAndGetAgent(
  email: string,
  password: string,
) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password });
  return agent;
}
