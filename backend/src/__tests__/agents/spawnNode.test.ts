import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('ai', () => ({
  streamText: vi.fn(),
}));

import { streamText } from 'ai';
import { generateSpawnLocation } from '../../agents/mapAgent';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

const parent = { name: 'Central Region', tierType: 'region', description: 'Hills and forests.', mandatory: { terrainType: 'Hills', dangerLevel: 3 } };
const world = { name: 'Aether', genre: 'fantasy', description: 'A vivid world of sky islands.' };

describe('generateSpawnLocation', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('returns a validated spec grounded in the parent', async () => {
    let capturedPrompt = '';
    mockedStreamText.mockImplementation((opts: { prompt: string }) => {
      capturedPrompt = opts.prompt;
      return {
        text: Promise.resolve(JSON.stringify({
          name: 'Emberford',
          description: 'A forge-side town under the hills.',
          mandatory: { type: 'Town', population: 3400, defense: 4, leader: 'Mayorin Col' },
        })),
      };
    });

    const spec = await generateSpawnLocation({ world, parent, model: {} as never, language: 'en' });
    expect(spec.name).toBe('Emberford');
    expect(spec.mandatory).toEqual({ type: 'Town', population: 3400, defense: 4, leader: 'Mayorin Col' });
    expect(capturedPrompt).toContain('Central Region');
  });

  it('throws on invalid mandatory so the route can fall back', async () => {
    mockedStreamText.mockImplementation(() => ({
      text: Promise.resolve(JSON.stringify({
        name: 'Nowhere',
        description: 'Empty.',
        mandatory: { type: 'Town' },
      })),
    }));
    await expect(generateSpawnLocation({ world, parent, model: {} as never, language: 'en' })).rejects.toThrow(/mandatory/);
  });
});
