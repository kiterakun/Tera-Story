/**
 * Theme a11y sweep — runs axe-core over the shell in all five themes.
 *
 * DESIGN.md §8 criterion: 0 axe violations per theme. The theme is
 * applied through `<html data-theme>`, which is also how the app shell
 * sets it (stores/uiStore.applyThemeToDom).
 *
 * Contrast is verified numerically (not by axe, which can't read CSS
 * variables in jsdom) in `design-system/tokens.test.ts` using the WCAG
 * formula from `design-system/tokens/contract.ts`.
 */

import { describe, expect, it, vi, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '../../components/Layout/Layout';
import { THEME_IDS } from '../../design-system/tokens/themes';

vi.mock('../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: vi.fn() }),
}));
vi.mock('../../stores/storyStore', () => ({
  useStoryStore: () => ({ currentPlaythrough: null }),
}));
vi.mock('../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) =>
    typeof selector === 'function'
      ? selector({ theme: 'voyage', setTheme: vi.fn() })
      : { theme: 'voyage', setTheme: vi.fn() },
  ),
}));

afterEach(() => {
  delete document.documentElement.dataset.theme;
});

function renderInTheme(theme: string, path: string, routePath: string) {
  document.documentElement.dataset.theme = theme;
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={<Layout><div>content</div></Layout>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('A11y — shell × 4 themes', () => {
  for (const theme of THEME_IDS) {
    it(`user-level shell has no axe violations in "${theme}"`, async () => {
      const { container } = renderInTheme(theme, '/worlds', '/worlds');
      expect(document.documentElement.dataset.theme).toBe(theme);
      const results = await axe(container);
      expect(results.violations).toEqual([]);
    });

    it(`playthrough shell has no axe violations in "${theme}"`, async () => {
      const { container } = renderInTheme(theme, '/play/pt-1', '/play/:playthroughId');
      const results = await axe(container);
      expect(results.violations).toEqual([]);
    });

    it(`world shell has no axe violations in "${theme}"`, async () => {
      const { container } = renderInTheme(theme, '/worlds/world-1', '/worlds/:worldId');
      const results = await axe(container);
      expect(results.violations).toEqual([]);
    });
  }
});

describe('A11y — mobile context nav', () => {
  it('context action bar keeps accessible names for every action', async () => {
    const { MobileContextNav } = await import('../../components/Layout/MobileContextNav');
    const { container } = render(
      <MemoryRouter initialEntries={['/play/pt-1']}>
        <Routes>
          <Route
            path="/play/:playthroughId"
            element={<MobileContextNav worldId="world-1" />}
          />
        </Routes>
      </MemoryRouter>,
    );
    const links = Array.from(container.querySelectorAll('a'));
    expect(links.length).toBeGreaterThanOrEqual(4);
    links.forEach((link) => {
      expect((link.textContent ?? '').trim().length).toBeGreaterThan(0);
    });
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});
