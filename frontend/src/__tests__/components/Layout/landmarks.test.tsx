/**
 * Landmark verification test — confirms all <nav> elements have
 * accessible names. axe-core equivalent check via attribute assertions.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TopNav } from '../../../components/Layout/TopNav';

vi.mock('../../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: vi.fn() }),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: () => ({ currentPlaythrough: null }),
}));
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) => (typeof selector === 'function' ? selector({ theme: 'dark', setTheme: vi.fn() }) : { theme: 'dark', setTheme: vi.fn() })),
}));

const USER_MENU = /user menu|người dùng/i;

function renderWithRouter(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={['/']}>{ui}</MemoryRouter>);
}

describe('Layout landmarks (axe-core parity check)', () => {
  it('primary nav landmark has an accessible name', () => {
    renderWithRouter(<TopNav />);
    // Label is i18n ("Primary navigation" / "Điều hướng chính") — assert the role, not the literal.
    const nav = screen.getByRole('navigation', { name: /primary navigation|điều hướng chính/i });
    expect(
      nav.hasAttribute('aria-label') || nav.hasAttribute('aria-labelledby'),
    ).toBe(true);
  });

  it('user menu landmark has an aria-label', () => {
    renderWithRouter(<TopNav />);
    // The label is i18n ("User menu" / "Menu người dùng") — assert presence.
    const nav = screen.getByRole('navigation', { name: USER_MENU });
    expect(nav.getAttribute('aria-label')).toBeTruthy();
  });

  it('mobile menu drawer landmark has aria-label', () => {
    renderWithRouter(<TopNav />);
    // Open the drawer
    fireEvent.click(screen.getByRole('button', { name: /Mở menu|Open menu/i }));
    const dialog = screen.getByRole('dialog', { name: /Menu di động|Mobile menu/i });
    expect(dialog).toHaveAttribute('aria-label', expect.stringMatching(/Menu di động|Mobile menu/));
  });

  it('mobile menu nav landmark has aria-label', () => {
    renderWithRouter(<TopNav />);
    fireEvent.click(screen.getByRole('button', { name: /Mở menu|Open menu/i }));
    const nav = screen.getByRole('navigation', { name: /Điều hướng di động|Mobile navigation/i });
    expect(nav).toHaveAttribute('aria-label', expect.stringMatching(/Điều hướng di động|Mobile navigation/));
  });

  /**
 * The old "More" dropdown landmark is gone — the global nav no longer
 * mixes context-scoped links (RISK_REGISTER FE-05/FE-06). Context tools
 * get their own labeled landmarks in WorldContextBar / PlaythroughContextBar
 * (see ContextNav.test.tsx).
 */

it('all nav elements in TopNav have accessible names (axe parity)', () => {
    const { container } = renderWithRouter(<TopNav />);
    const navs = container.querySelectorAll('nav');
    expect(navs.length).toBeGreaterThanOrEqual(2);
    navs.forEach((nav) => {
      expect(
        nav.hasAttribute('aria-label') || nav.hasAttribute('aria-labelledby'),
      ).toBe(true);
    });
  });
});
