import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('ai', () => ({
  streamText: vi.fn(),
}));

import { streamText } from 'ai';
import { enrichWorld } from '../../agents/supportAgent';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

function stat(key: string) {
  return { key, type: 'number', min: 0, max: 100, defaultValue: 10, displayFormat: '{v}' };
}

function richWorld() {
  return {
    name: 'Rich World',
    description: 'A textured world',
    genre: 'fantasy',
    mapScale: 'world',
    resourceTemplates: Array.from({ length: 10 }, (_, i) => stat(`Stat ${i + 1}`)),
    specialItemTemplates: Array.from({ length: 7 }, (_, i) => ({
      category: `Category ${i + 1}`,
      description: `Category ${i + 1} description`,
      fields: [
        { name: 'Power', type: 'number' },
        { name: 'Rank', type: 'enum', options: ['A', 'B'] },
        { name: 'Origin', type: 'text' },
      ],
    })),
    organizationTemplates: Array.from({ length: 6 }, (_, i) => ({
      type: `org-${i + 1}`,
      description: `Org ${i + 1}`,
      defaultStats: [stat('Influence'), stat('Wealth'), stat('Might')],
    })),
  };
}

function sparseWorld() {
  return {
    name: 'Sparse World',
    description: 'A thin world',
    genre: 'fantasy',
    mapScale: 'world',
    resourceTemplates: [stat('Sinh lực'), stat('Sức mạnh')],
    specialItemTemplates: [{
      category: 'Technique',
      description: 'Only one category',
      fields: [{ name: 'Power', type: 'number' }],
    }],
    organizationTemplates: [{
      type: 'guild',
      description: 'Only one type',
      defaultStats: [stat('Influence')],
    }],
  };
}

describe('enrichWorld abundance gate', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('retries once with RICHER WORLD correction when the first reply is sparse but valid', async () => {
    const prompts: string[] = [];
    mockedStreamText
      .mockImplementationOnce((opts: { prompt: string }) => {
        prompts.push(opts.prompt);
        return { text: Promise.resolve(JSON.stringify(sparseWorld())) };
      })
      .mockImplementationOnce((opts: { prompt: string }) => {
        prompts.push(opts.prompt);
        return { text: Promise.resolve(JSON.stringify(richWorld())) };
      });

    const result = await enrichWorld('A river kingdom', {} as never, 'en', 'world');
    expect(result.name).toBe('Rich World');
    expect(mockedStreamText).toHaveBeenCalledTimes(2);
    expect(prompts[1]).toContain('GENERATE A RICHER WORLD');
    expect(prompts[1]).toContain('resourceTemplates: got 2, need 8–12');
    expect(prompts[1]).toContain('specialItemTemplates: got 1, need 6–8');
    expect(prompts[1]).toContain('organizationTemplates: got 1, need 5–7');
    // Location stats are intentionally not generated here any more.
    expect(prompts[1]).not.toContain('locationResourceTemplates');
  });

  it('returns immediately when the first reply already meets the rich floors', async () => {
    mockedStreamText.mockImplementationOnce(() => ({
      text: Promise.resolve(JSON.stringify(richWorld())),
    }));

    const result = await enrichWorld('A river kingdom', {} as never, 'en', 'world');
    expect(result.name).toBe('Rich World');
    expect(mockedStreamText).toHaveBeenCalledTimes(1);
  });

  it('support-world prompt carries the abundance targets and no location templates', async () => {
    let system = '';
    mockedStreamText.mockImplementationOnce((opts: { system: string }) => {
      system = opts.system;
      return { text: Promise.resolve(JSON.stringify(richWorld())) };
    });

    await enrichWorld('A river kingdom', {} as never, 'en', 'world');
    expect(system).toContain('Abundance over brevity');
    expect(system).toContain('8–12 stats');
    expect(system).toContain('6–8 thematically distinct categories');
    expect(system).toContain('5–7 organization types');
    expect(system).not.toContain('locationResourceTemplates');
  });
});
