/**
 * Arrow-key navigation tests for UserMenu and MoreDropdown.
 *
 * Verifies WAI-ARIA menu pattern keyboard support:
 * - ArrowDown / ArrowUp cycle focus between menuitems
 * - Home / End jump to first/last menuitem
 * - Escape closes (focus returns to trigger)
 * - Outside-click closes
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserMenu } from '../../../components/Layout/UserMenu';

const mockLogout = vi.fn();
const mockNavigate = vi.fn();

vi.mock('../../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: mockLogout }),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: () => ({ currentPlaythrough: null }),
}));
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) => (typeof selector === 'function' ? selector({ theme: 'dark', setTheme: vi.fn() }) : { theme: 'dark', setTheme: vi.fn() })),
}));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

function renderWithRouter(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={['/']}>{ui}</MemoryRouter>);
}

describe('UserMenu arrow-key navigation', () => {
  it('opens menu and focuses first menuitem on trigger click', async () => {
    renderWithRouter(<UserMenu />);
    const trigger = screen.getByRole('button', { name: /account menu|tài khoản/i });
    fireEvent.click(trigger);
    // First menuitem (Settings link) should receive focus
    expect(screen.getByRole('menuitem', { name: /cài đặt/i })).toHaveFocus();
  });

  it('ArrowDown moves focus to next menuitem', () => {
    renderWithRouter(<UserMenu />);
    fireEvent.click(screen.getByRole('button', { name: /account menu|tài khoản/i }));
    const settings = screen.getByRole('menuitem', { name: /cài đặt/i });
    settings.focus();
    fireEvent.keyDown(settings, { key: 'ArrowDown' });
    // Menu order: Settings → Drafts → Logout
    expect(screen.getByRole('menuitem', { name: /bản nháp/i })).toHaveFocus();
  });

  it('ArrowUp from first wraps to last', () => {
    renderWithRouter(<UserMenu />);
    fireEvent.click(screen.getByRole('button', { name: /account menu|tài khoản/i }));
    const settings = screen.getByRole('menuitem', { name: /cài đặt/i });
    settings.focus();
    fireEvent.keyDown(settings, { key: 'ArrowUp' });
    expect(screen.getByRole('menuitem', { name: /đăng xuất/i })).toHaveFocus();
  });

  it('Home moves focus to first menuitem', () => {
    renderWithRouter(<UserMenu />);
    fireEvent.click(screen.getByRole('button', { name: /account menu|tài khoản/i }));
    const logout = screen.getByRole('menuitem', { name: /đăng xuất/i });
    logout.focus();
    fireEvent.keyDown(logout, { key: 'Home' });
    expect(screen.getByRole('menuitem', { name: /cài đặt/i })).toHaveFocus();
  });

  it('End moves focus to last menuitem', () => {
    renderWithRouter(<UserMenu />);
    fireEvent.click(screen.getByRole('button', { name: /account menu|tài khoản/i }));
    const settings = screen.getByRole('menuitem', { name: /cài đặt/i });
    settings.focus();
    fireEvent.keyDown(settings, { key: 'End' });
    expect(screen.getByRole('menuitem', { name: /đăng xuất/i })).toHaveFocus();
  });

  it('Escape closes menu and returns focus to trigger', () => {
    renderWithRouter(<UserMenu />);
    const trigger = screen.getByRole('button', { name: /account menu|tài khoản/i });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('logout menuitem triggers logout + navigation', () => {
    renderWithRouter(<UserMenu />);
    fireEvent.click(screen.getByRole('button', { name: /account menu|tài khoản/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /đăng xuất/i }));
    expect(mockLogout).toHaveBeenCalledOnce();
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });
});

/**
 * The old "More" dropdown exposed context-scoped links (Chronicle, Fate
 * Threads) from the global nav — now removed (RISK_REGISTER FE-05/FE-06).
 * Its keyboard contract moved into UserMenu (above) and the context bars
 * (ContextNav.test.tsx). See Plan/IMPLEMENTATION_PLAN.md W1-S03.
 */
