import { describe, it, expect } from 'vitest';
import { buildArcExcerpt } from '../../../services/story/arcSummary';

describe('buildArcExcerpt', () => {
  it('includes the choices presented at each chapter end (decision points survive summarization)', () => {
    const excerpt = buildArcExcerpt([
      { chapterIndex: 0, content: 'The gate looms.', choices: [{ text: 'Knock', type: 'continue' }] },
      {
        chapterIndex: 1,
        content: 'The guard draws his sword.',
        choices: [
          { text: 'Surrender the key', type: 'new_arc' },
          { text: 'Run', type: 'custom' },
        ],
      },
    ]);

    expect(excerpt).toContain('[Chapter 1]');
    expect(excerpt).toContain('"Knock" (continue)');
    expect(excerpt).toContain('"Surrender the key" (new_arc)');
    expect(excerpt).toContain('"Run" (custom)');
    // Chronological order preserved.
    expect(excerpt.indexOf('[Chapter 1]')).toBeLessThan(excerpt.indexOf('[Chapter 2]'));
  });

  it('allocates the budget newest-first so a long arc keeps its ending', () => {
    const chapters = [
      { chapterIndex: 0, content: 'a'.repeat(4000) },
      { chapterIndex: 1, content: 'b'.repeat(4000) },
      { chapterIndex: 2, content: 'THE ENDING', choices: [{ text: 'Begin anew', type: 'new_arc' }] },
    ];
    const excerpt = buildArcExcerpt(chapters, 6000, 6000);
    expect(excerpt).toContain('THE ENDING');
    expect(excerpt).toContain('"Begin anew" (new_arc)');
  });
});
