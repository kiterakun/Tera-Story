import request from 'supertest';
import { app } from '../../index';
import { registerAndGetAgent } from '../helpers';
import { User } from '../../models/User';
import { UserSettings } from '../../models/UserSettings';
import { decrypt } from '../../services/encryption';

describe('Settings routes', () => {
  beforeAll(async () => {
    await User.syncIndexes();
  });

  describe('GET /api/settings', () => {
    it('auto-creates and returns default settings', async () => {
      const agent = await registerAndGetAgent({ username: 'settingsuser', email: 'settings@test.com' });

      const res = await agent.get('/api/settings');

      expect(res.status).toBe(200);
      expect(res.body.settings).toBeDefined();
      expect(res.body.settings.language).toBe('en');
      expect(res.body.settings.theme).toBe('dark');
      expect(res.body.settings.aiSettings).toBeDefined();
      expect(res.body.settings.writerAgent).toBeUndefined();
      expect(res.body.settings.aiSettings.writerAgent.provider).toBe('openai');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app).get('/api/settings');

      expect(res.status).toBe(401);
    });
  });

  describe('PUT /api/settings', () => {
    it('updates language', async () => {
      const agent = await registerAndGetAgent({ username: 'settings2', email: 'settings2@test.com' });

      const res = await agent
        .put('/api/settings')
        .send({ language: 'vi' });

      expect(res.status).toBe(200);
      expect(res.body.settings.language).toBe('vi');
    });

    it('updates theme', async () => {
      const agent = await registerAndGetAgent({ username: 'settings3', email: 'settings3@test.com' });

      const res = await agent
        .put('/api/settings')
        .send({ theme: 'light' });

      expect(res.status).toBe(200);
      expect(res.body.settings.theme).toBe('light');
    });

    it('updates both language and theme', async () => {
      const agent = await registerAndGetAgent({ username: 'settings4', email: 'settings4@test.com' });

      const res = await agent
        .put('/api/settings')
        .send({ language: 'vi', theme: 'light' });

      expect(res.status).toBe(200);
      expect(res.body.settings.language).toBe('vi');
      expect(res.body.settings.theme).toBe('light');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app)
        .put('/api/settings')
        .send({ language: 'vi' });

      expect(res.status).toBe(401);
    });
  });

  describe('PUT /api/settings/ai', () => {
    it('updates AI provider settings', async () => {
      const agent = await registerAndGetAgent({ username: 'settingsai', email: 'settingsai@test.com' });

      const res = await agent
        .put('/api/settings/ai')
        .send({
          writerAgent: { provider: 'anthropic', model: 'claude-3-5-sonnet', apiKey: 'sk-ant-test1234' },
        });

      expect(res.status).toBe(200);
      expect(res.body.settings.aiSettings.writerAgent.provider).toBe('anthropic');
      expect(res.body.settings.aiSettings.writerAgent.model).toBe('claude-3-5-sonnet');
      // API key should be masked in response
      expect(res.body.settings.aiSettings.writerAgent.apiKey).toMatch(/sk-\*{4}/);
    });

    it('updates multiple AI agents at once', async () => {
      const agent = await registerAndGetAgent({ username: 'settingsai2', email: 'settingsai2@test.com' });

      const res = await agent
        .put('/api/settings/ai')
        .send({
          writerAgent: { provider: 'openai', model: 'gpt-4-turbo' },
          imageAgent: { provider: 'openai', model: 'dall-e-3' },
        });

      expect(res.status).toBe(200);
      expect(res.body.settings.aiSettings.writerAgent.model).toBe('gpt-4-turbo');
      expect(res.body.settings.aiSettings.imageAgent.model).toBe('dall-e-3');
    });

    it('returns 401 without auth', async () => {
      const res = await request(app)
        .put('/api/settings/ai')
        .send({
          writerAgent: { provider: 'openai', model: 'gpt-4o' },
        });

      expect(res.status).toBe(401);
    });

    it('preserves the stored API key when only the model changes (masked key echoed)', async () => {
      const email = 'settingskey@test.com';
      const agent = await registerAndGetAgent({ username: 'settingskey', email });

      // Store a real key.
      await agent.put('/api/settings/ai').send({
        writerAgent: { provider: 'openai', model: 'gpt-4o', apiKey: 'sk-real-secret-9999' },
      });

      const user = await User.findOne({ email });
      const before = await UserSettings.findOne({ userId: user!._id });
      expect(decrypt(before!.aiSettings!.writerAgent!.apiKey!)).toBe('sk-real-secret-9999');

      // The UI echoes the masked key back when the user edits only the model.
      const res = await agent.put('/api/settings/ai').send({
        writerAgent: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-****9999' },
      });

      expect(res.status).toBe(200);
      expect(res.body.settings.aiSettings.writerAgent.model).toBe('gpt-4o-mini');

      // The real key must survive (not replaced by the mask).
      const after = await UserSettings.findOne({ userId: user!._id });
      expect(decrypt(after!.aiSettings!.writerAgent!.apiKey!)).toBe('sk-real-secret-9999');
    });

    it('persists reasoning settings for LLM agents', async () => {
      const agent = await registerAndGetAgent({ username: 'settingsreason', email: 'settingsreason@test.com' });

      const res = await agent.put('/api/settings/ai').send({
        writerAgent: {
          provider: 'anthropic',
          model: 'claude-sonnet-4-5',
          reasoning: { effort: 'high', thinkingBudget: 16000 },
        },
      });

      expect(res.status).toBe(200);
      expect(res.body.settings.aiSettings.writerAgent.reasoning).toEqual({
        effort: 'high',
        thinkingBudget: 16000,
      });
    });

    it('rejects image-only providers for LLM agents and LLM-only providers for the image agent', async () => {
      const agent = await registerAndGetAgent({ username: 'settingsplit', email: 'settingsplit@test.com' });

      const badLlm = await agent.put('/api/settings/ai').send({
        writerAgent: { provider: 'nvidia', model: 'some-llm' },
      });
      expect(badLlm.status).toBe(400);

      const badImage = await agent.put('/api/settings/ai').send({
        imageAgent: { provider: 'anthropic', model: 'claude-sonnet-4-5' },
      });
      expect(badImage.status).toBe(400);

      const goodImage = await agent.put('/api/settings/ai').send({
        imageAgent: { provider: 'google', model: 'gemini-2.5-flash-image' },
      });
      expect(goodImage.status).toBe(200);
      expect(goodImage.body.settings.aiSettings.imageAgent.provider).toBe('google');
    });

    it('accepts custom (OpenAI-compatible) for the image agent', async () => {
      const agent = await registerAndGetAgent({ username: 'settingscustomimg', email: 'settingscustomimg@test.com' });

      const res = await agent.put('/api/settings/ai').send({
        imageAgent: { provider: 'custom', model: 'flux-1-schnell', baseUrl: 'https://gateway.example/v1', apiKey: 'sk-custom-test1234' },
      });

      expect(res.status).toBe(200);
      expect(res.body.settings.aiSettings.imageAgent.provider).toBe('custom');
      expect(res.body.settings.aiSettings.imageAgent.baseUrl).toBe('https://gateway.example/v1');
      expect(res.body.settings.aiSettings.imageAgent.apiKey).toMatch(/sk-\*{4}/);
    });

    it('rejects invalid reasoning effort', async () => {
      const agent = await registerAndGetAgent({ username: 'settingseffort', email: 'settingseffort@test.com' });

      const res = await agent.put('/api/settings/ai').send({
        writerAgent: { provider: 'openai', model: 'gpt-5', reasoning: { effort: 'ludicrous' } },
      });

      expect(res.status).toBe(400);
    });
  });
});
