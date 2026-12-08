import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Reader shell contract (W2-S01, updated).
 *
 * The reader no longer renders a right-side ContextDock rail. Instead,
 * a floating action bar with popup buttons (Game panel, Event log,
 * Echoes, Whispers, Focus mode) replaces it — the reading column gets
 * full width on all screen sizes.
 */
describe('StoryReaderPage imports', () => {
  it('renders popup buttons instead of a context dock sidebar', () => {
    const source = readFileSync(resolve(__dirname, '../../pages/StoryReaderPage.tsx'), 'utf8');

    // The old ContextDock rail is gone.
    expect(source).not.toContain('<ReaderContextDock');
    // The new floating action bar with popup buttons is present, and the
    // dock keeps the Game button (the header segment has no Game tab).
    expect(source).toContain('setEventLogOpen(true)');
    expect(source).toContain('onClick={openGamePanel}');
  });

  it('reads playthroughId from useParams, not from a store', () => {
    const source = readFileSync(resolve(__dirname, '../../pages/StoryReaderPage.tsx'), 'utf8');
    expect(source).toContain('useParams<');
    expect(source).not.toContain("useStoryStore(s => s.playthroughId)");
  });

  it('keeps the protagonist guard for playthroughs with no protagonist', () => {
    const source = readFileSync(resolve(__dirname, '../../pages/StoryReaderPage.tsx'), 'utf8');
    expect(source).toContain('<ProtagonistGuard');
  });
});