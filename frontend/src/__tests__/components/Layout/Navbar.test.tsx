import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Navbar } from '../../../components/Layout/Navbar';

vi.mock('../../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: vi.fn() }),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: () => ({ currentPlaythrough: null }),
}));
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) => (typeof selector === 'function' ? selector({ theme: 'mist', setTheme: vi.fn() }) : { theme: 'mist', setTheme: vi.fn() })),
}));

function renderWithRouter(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={['/']}>{ui}</MemoryRouter>);
}

const PRIMARY_NAV = /primary navigation|điều hướng chính/i;

describe('Navbar (TopNav)', () => {
  it('renders the brand wordmark', () => {
    renderWithRouter(<Navbar />);
    // The wordmark is text, not the old logo.png image asset.
    expect(screen.getByText(/tera/i)).toBeInTheDocument();
  });

  it('renders primary navigation landmark', () => {
    renderWithRouter(<Navbar />);
    expect(screen.getByRole('navigation', { name: PRIMARY_NAV })).toBeInTheDocument();
  });

  it('primary nav contains Worlds, Gallery, Achievements, Friends, Settings — user-level only', () => {
    renderWithRouter(<Navbar />);
    const nav = screen.getByRole('navigation', { name: PRIMARY_NAV });
    // setup.ts defaults to Vietnamese
    expect(nav.textContent).toMatch(/thế giới/i);
    expect(nav.textContent).toMatch(/bộ sưu tập/i);
    expect(nav.textContent).toMatch(/thành tựu/i);
    expect(nav.textContent).toMatch(/bạn bè/i);
    expect(nav.textContent).toMatch(/cài đặt/i);
  });

  it('never links to playthrough-scoped routes (RISK_REGISTER §A)', () => {
    renderWithRouter(<Navbar />);
    const nav = screen.getByRole('navigation', { name: PRIMARY_NAV });
    const html = nav.innerHTML;
    for (const forbidden of ['/chronicle', '/play/', '/threads', '/playthroughs/']) {
      expect(html).not.toContain(forbidden);
    }
  });

  it('renders theme toggle button with aria-label (desktop + mobile)', () => {
    renderWithRouter(<Navbar />);
    const btns = screen.getAllByRole('button', { name: /switch theme/i });
    expect(btns.length).toBeGreaterThanOrEqual(1);
  });

  it('renders UserMenu with aria-label', () => {
    renderWithRouter(<Navbar />);
    const userBtn = screen.getByRole('button', { name: /account menu|tài khoản/i });
    expect(userBtn).toBeInTheDocument();
  });

  it('renders hamburger menu button (visible mobile)', () => {
    renderWithRouter(<Navbar />);
    const ham = screen.getByRole('button', { name: /Mở menu|Open menu/i });
    expect(ham).toBeInTheDocument();
  });
});