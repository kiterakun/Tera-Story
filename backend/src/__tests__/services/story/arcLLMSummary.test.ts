import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('ai', () => ({
  streamText: vi.fn(),
}));

import { streamText } from 'ai';
import { summarizeArcWithLLM } from '../../../services/story/arcLLMSummary';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

const chapters = [
  { chapterIndex: 0, content: 'The journey begins.', choices: [{ text: 'Press on', type: 'continue' }] },
  { chapterIndex: 1, content: 'The guard draws his sword.', choices: [{ text: 'Leave the city behind', type: 'new_arc' }] },
];

describe('summarizeArcWithLLM', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('returns the cleaned summary and prompts with chapter choices + closing choice', async () => {
    let capturedPrompt = '';
    mockedStreamText.mockImplementation((opts: { prompt: string }) => {
      capturedPrompt = opts.prompt;
      return { text: Promise.resolve('```\nThe hero crossed the city. Ends at the gates.\n```') };
    });

    const summary = await summarizeArcWithLLM({
      model: {} as never,
      language: 'en',
      chapters,
      closingChoiceText: 'Leave the city behind',
    });

    expect(summary).toBe('The hero crossed the city. Ends at the gates.');
    expect(capturedPrompt).toContain('"Leave the city behind" (new_arc)');
    expect(capturedPrompt).toContain('begin a new arc with: "Leave the city behind"');
  });

  it('throws on empty model output so callers can fall back', async () => {
    mockedStreamText.mockImplementation(() => ({ text: Promise.resolve('   ') }));

    await expect(
      summarizeArcWithLLM({ model: {} as never, language: 'en', chapters }),
    ).rejects.toThrow(/empty/);
  });
});
