/**
 * W2-S05 acceptance: the reader actually wires `onAchievementUnlock` /
 * `onLevelUp` into `useSSE`.
 *
 * `useSSE` has always declared these two handlers, and the backend emits
 * `achievement_unlock` / `level_up` events — but the reader never passed
 * them, so unlocking an achievement mid-read did nothing until the next
 * full page load.
 *
 * This is a source-level assertion, because the wiring lives in a hook
 * call inside a big page component that needs the whole backend mocked
 * to render (see `pages/StoryReaderLoadingStates.test.tsx` for the
 * render-level coverage).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  resolve(__dirname, '../../pages/StoryReaderPage.tsx'),
  'utf8',
);

describe('StoryReaderPage — SSE wiring (W2-S05)', () => {
  it('passes onAchievementUnlock to useSSE', () => {
    expect(source).toContain('onAchievementUnlock:');
  });

  it('passes onLevelUp to useSSE', () => {
    expect(source).toContain('onLevelUp:');
  });

  it('opens the level-up modal from the SSE handler', () => {
    // The LevelUpModal existed but could only be opened by the progress
    // poll; the SSE path must set the same state.
    expect(source).toMatch(/setLevelUpModal\(\{\s*show:\s*true/);
  });

  it('refetches progression so XP/level badges update', () => {
    expect(source).toContain('refetchProgress()');
  });

  it('keeps the 3s generation poll + resumeChapter intact', () => {
    expect(source).toContain('}, 3000);');
    expect(source).toContain('resumeChapter(');
  });
});