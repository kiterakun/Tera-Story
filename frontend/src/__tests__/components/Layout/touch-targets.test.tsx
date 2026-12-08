/**
 * Touch target compliance test — verifies every interactive element in
 * the Layout meets WCAG 2.1 AA minimum 44×44px hit target.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TopNav } from '../../../components/Layout/TopNav';
import { AppHeader } from '../../../components/Layout/AppHeader';

vi.mock('../../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: vi.fn() }),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: vi.fn((selector?: (s: unknown) => unknown) =>
    typeof selector === 'function'
      ? selector({
          currentPlaythrough: { _id: 'pt-1', worldId: 'w-1', name: 'PT' },
          world: { _id: 'w-1', name: 'W' },
        })
      : { currentPlaythrough: null, world: null },
  ),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: () => ({ currentPlaythrough: null }),
}));
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) => (typeof selector === 'function' ? selector({ theme: 'dark', setTheme: vi.fn() }) : { theme: 'dark', setTheme: vi.fn() })),
}));

function renderWithRouter(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={['/']}>{ui}</MemoryRouter>);
}

describe('Layout touch target compliance (WCAG 2.1 AA ≥44×44px)', () => {
  it('ThemeToggle has min-h-[44px] and min-w-[44px]', () => {
    renderWithRouter(<TopNav />);
    screen.getAllByRole('button', { name: /switch theme/i }).forEach((btn) => {
      expect(btn).toHaveClass('min-h-[44px]');
      expect(btn).toHaveClass('min-w-[44px]');
    });
  });

  it('hamburger button has min-h-[44px] and min-w-[44px]', () => {
    renderWithRouter(<TopNav />);
    const btn = screen.getByRole('button', { name: /Mở menu|Open menu/i });
    expect(btn).toHaveClass('min-h-[44px]');
    expect(btn).toHaveClass('min-w-[44px]');
  });

  it('user menu button has min-h-[44px]', () => {
    renderWithRouter(<TopNav />);
    const btn = screen.getByRole('button', { name: /account menu|tài khoản/i });
    expect(btn.className).toMatch(/min-h-\[44px\]/);
  });

  it('every top-nav link has min-h-[44px] (user-level only)', () => {
    renderWithRouter(<TopNav />);
    const nav = screen.getByRole('navigation', { name: /primary navigation|điều hướng chính/i });
    nav.querySelectorAll('a').forEach((link) => {
      expect(link.className).toMatch(/min-h-\[44px\]/);
    });
  });

  it('every context segment tab has min-h-[44px] (world + playthrough)', () => {
    renderWithRouter(
      <AppHeader context={{ kind: 'world', id: 'world-1', title: 'W' }} />,
    );
    const seg = screen.getByTestId('context-segment');
    seg.querySelectorAll('a').forEach((link) => {
      expect(link.className).toMatch(/min-h-\[44px\]/);
    });
  });
});
