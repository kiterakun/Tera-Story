import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Reader shell contract (W2-S01).
 *
 * The reader rail changed with the context-aware navigation model:
 *   - desktop (xl) right rail  → `ReaderContextDock`
 *   - RPG state (stats/inventory/abilities/relations) → `ReaderMobileNav`
 *     drawer + the Game panel, not a third always-on sidebar
 *
 * So the source-level assertions now check the *new* wiring instead of
 * the old `<RPGPanel` sidebar. The mobile drawer still renders RPGPanel,
 * which its own test (`components/story-reader/ReaderMobileNav.test.tsx`)
 * covers by render.
 */
describe('StoryReaderPage imports', () => {
  it('renders the context dock on desktop instead of a third sidebar', () => {
    const source = readFileSync(resolve(__dirname, '../../pages/StoryReaderPage.tsx'), 'utf8');

    expect(source).toContain('<ReaderContextDock');
    expect(source).toMatch(/import\s*\{\s*ReaderContextDock\s*\}\s*from\s*['"]\.\.\/components\/story-reader\/ReaderContextDock['"]/);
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