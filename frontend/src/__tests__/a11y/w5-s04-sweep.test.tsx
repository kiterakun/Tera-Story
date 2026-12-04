/**
 * W5-S04 — A11y & responsive sweep (static guarantees).
 *
 * Complements the rendered axe sweeps (theme-sweep.test.tsx, smoke.test.tsx)
 * with source-level proofs the brief calls out explicitly:
 *
 * 1. The global TopNav contains NO playthrough-scoped links — those live only
 *    in WorldContextBar / PlaythroughContextBar / MobileContextNav, which are
 *    gated on a real `useParams` id (see ContextNav.test.tsx).
 * 2. A `prefers-reduced-motion` override exists in index.css.
 * 3. The four themes each declare `color-scheme` (so the UA picks the right
 *    scrollbar/form styling — a responsive/a11y concern).
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const SRC = resolve(__dirname, '../..');

function read(rel: string): string {
  return readFileSync(resolve(SRC, rel), 'utf-8');
}

describe('W5-S04 — global nav must not reach playthrough-scoped routes', () => {
  const topNav = read('components/Layout/TopNav.tsx');

  it('TopNav links only user-level destinations', () => {
    // No playthrough/chronicle/map deep links in the global nav source.
    expect(topNav).not.toMatch(/to=["'`]\/play\//);
    expect(topNav).not.toMatch(/to=["'`]\/chronicle\//);
    expect(topNav).not.toMatch(/to=["'`]\/playthroughs\//);
    // No world-detail fragment tabs (characters/organizations were removed).
    expect(topNav).not.toMatch(/section-characters/);
    expect(topNav).not.toMatch(/section-organizations/);
  });

  it('TopNav still exposes the five user-level destinations', () => {
    for (const path of ['/worlds', '/gallery', '/achievements', '/friends', '/settings']) {
      expect(topNav).toContain(`to="${path}"`);
    }
  });
});

describe('W5-S04 — reduced motion + color-scheme', () => {
  const css = read('index.css');

  it('honors prefers-reduced-motion', () => {
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });

  it('declares color-scheme for every theme', () => {
    const light = (css.match(/color-scheme:\s*light/g) ?? []).length;
    const dark = (css.match(/color-scheme:\s*dark/g) ?? []).length;
    // mist + library are light, dusk + moon are dark.
    expect(light).toBeGreaterThanOrEqual(2);
    expect(dark).toBeGreaterThanOrEqual(2);
  });
});