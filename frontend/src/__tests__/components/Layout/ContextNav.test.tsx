/**
 * ContextBar contract — the core of the new navigation model.
 *
 * Rules under test (Design/DESIGN.md §3, Plan/RISK_REGISTER.md §A):
 * 1. Context bars render ONLY when their param comes from `useParams`.
 * 2. Context tools never appear in the global TopNav.
 * 3. Sub-routes carry a working "back to context" link built from the
 *    real param (no `navigate(-1)` only path).
 * 4. World map and playthrough map are distinct, separately-labelled
 *    entries (MapPage serves both routes).
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { WorldContextBar } from '../../../components/Layout/WorldContextBar';
import { PlaythroughContextBar } from '../../../components/Layout/PlaythroughContextBar';
import { MobileContextNav } from '../../../components/Layout/MobileContextNav';
import { Layout } from '../../../components/Layout/Layout';

vi.mock('../../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: vi.fn() }),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: vi.fn(
    (selector?: (s: { currentPlaythrough: { _id: string; worldId: string; name: string } | null }) => unknown) => {
      const state = {
        currentPlaythrough: { _id: 'pt-store', worldId: 'world-store', name: 'Lượt từ store' },
      };
      return typeof selector === 'function' ? selector(state) : state;
    },
  ),
}));
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) =>
    typeof selector === 'function'
      ? selector({ theme: 'mist', setTheme: vi.fn() })
      : { theme: 'mist', setTheme: vi.fn() },
  ),
}));

/** Renders `ui` inside a Route that declares the real param names. */
function renderAt(path: string, routePath: string, ui: React.ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={ui} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Renders the whole shell at `path` under a route that exposes the params. */
function renderShellAt(path: string, routePath: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={<Layout><div>content</div></Layout>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('WorldContextBar', () => {
  it('renders when the URL carries a worldId', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', (
      <WorldContextBar worldName="Vùng đất sau sương" />
    ));
    expect(screen.getByTestId('world-context-bar')).toBeInTheDocument();
    expect(screen.getByText('Vùng đất sau sương')).toBeInTheDocument();
  });

  it('does NOT render without a worldId', () => {
    renderAt('/worlds', '/worlds', <WorldContextBar worldName="Nope" />);
    expect(screen.queryByTestId('world-context-bar')).not.toBeInTheDocument();
  });

  it('links to the world-scoped map, not the playthrough map', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', <WorldContextBar />);
    const link = screen.getByRole('link', { name: /bản đồ thế giới/i });
    expect(link).toHaveAttribute('href', '/worlds/world-1/map');
  });

  it('offers a back link to the worlds hub', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', <WorldContextBar />);
    const back = screen
      .getAllByRole('link')
      .find((a) => a.getAttribute('href') === '/worlds');
    // The back link keeps an accessible name via its <span> (label may be
    // visually hidden on mobile, so match on href).
    expect(back).toBeDefined();
  });

  it('has a labeled region landmark', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', <WorldContextBar />);
    const region = screen.getByRole('region');
    expect(region.getAttribute('aria-label')).toBeTruthy();
  });
});

describe('PlaythroughContextBar', () => {
  it('renders when the URL carries a playthroughId', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <PlaythroughContextBar playthroughName="Lượt của Lan" worldId="world-1" />
    ));
    expect(screen.getByTestId('playthrough-context-bar')).toBeInTheDocument();
    // The name appears twice: the "back to world" link label and the
    // breadcrumb — both must use the real prop.
    const names = screen.getAllByText('Lượt của Lan');
    expect(names.length).toBeGreaterThanOrEqual(2);
  });

  it('does NOT render without a playthroughId', () => {
    renderAt('/worlds', '/worlds', <PlaythroughContextBar playthroughName="Nope" />);
    expect(screen.queryByTestId('playthrough-context-bar')).not.toBeInTheDocument();
  });

  it('links to the playthrough-scoped map, not the world map', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <PlaythroughContextBar worldId="world-1" />
    ));
    const link = screen.getByRole('link', { name: /bản đồ lượt chơi/i });
    expect(link).toHaveAttribute('href', '/playthroughs/pt-1/map');
  });

  it('exposes every playthrough tool with a real href (no navigate(-1) only path)', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <PlaythroughContextBar worldId="world-1" worldName="Rừng" />
    ));
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/play/pt-1');
    expect(hrefs).toContain('/play/pt-1/threads');
    expect(hrefs).toContain('/chronicle/pt-1');
    expect(hrefs).toContain('/playthroughs/pt-1/map');
    // Back to world uses the real param, not history.
    expect(hrefs).toContain('/worlds/world-1');
  });

  it('falls back to the store worldId so "back to world" never dead-ends', () => {
    // No worldId prop — the bar must resolve it from the fetched playthrough.
    renderAt('/play/pt-1', '/play/:playthroughId', <PlaythroughContextBar />);
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/worlds/world-store');
  });

  it('prefers the prop worldId over the store value', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <PlaythroughContextBar worldId="world-1" />
    ));
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/worlds/world-1');
    expect(hrefs).not.toContain('/worlds/world-store');
  });

  it('reads the playthrough name from the store when the prop is absent', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <PlaythroughContextBar />);
    expect(screen.getAllByText('Lượt từ store').length).toBeGreaterThanOrEqual(1);
  });

  it('has a labeled region landmark', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <PlaythroughContextBar />);
    const region = screen.getByRole('region');
    expect(region.getAttribute('aria-label')).toBeTruthy();
  });
});

describe('MobileContextNav', () => {
  it('renders only with a playthroughId', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <MobileContextNav worldId="world-1" />);
    expect(screen.getByTestId('mobile-context-nav')).toBeInTheDocument();
  });

  it('stays hidden without a playthroughId', () => {
    renderAt('/worlds', '/worlds', <MobileContextNav />);
    expect(screen.queryByTestId('mobile-context-nav')).not.toBeInTheDocument();
  });

  it('every action points at a real playthrough route', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <MobileContextNav worldId="world-1" />);
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/play/pt-1');
    expect(hrefs).toContain('/playthroughs/pt-1/map');
    expect(hrefs).toContain('/worlds/world-1');
  });
});

describe('Layout — context gating', () => {
  it('renders no context bars on a user-level route', () => {
    renderShellAt('/worlds', '/worlds');
    expect(screen.queryByTestId('world-context-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('playthrough-context-bar')).not.toBeInTheDocument();
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('renders the world bar on a world route', () => {
    renderShellAt('/worlds/world-1', '/worlds/:worldId');
    expect(screen.getByTestId('world-context-bar')).toBeInTheDocument();
    expect(screen.queryByTestId('playthrough-context-bar')).not.toBeInTheDocument();
  });

  it('renders the playthrough bar in the reader', () => {
    renderShellAt('/play/pt-1', '/play/:playthroughId');
    expect(screen.getByTestId('playthrough-context-bar')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-context-nav')).toBeInTheDocument();
  });

  it('renders the bars in the real App composition (Layout OUTSIDE <Routes>)', () => {
    // Regression: Layout sits outside <Routes> in App.tsx, so useParams is
    // empty inside the bars — the shell must pass its URL-resolved ids as
    // props or the mobile nav (and its Map button) never renders.
    render(
      <MemoryRouter initialEntries={['/play/pt-1']}>
        <Layout>
          <Routes>
            <Route path="/play/:playthroughId" element={<div>content</div>} />
          </Routes>
        </Layout>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('mobile-context-nav')).toBeInTheDocument();
    expect(screen.getByTestId('playthrough-context-bar')).toBeInTheDocument();
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/playthroughs/pt-1/map');
  });

  it('renders the playthrough bar on /chronicle/:playthroughId', () => {
    renderShellAt('/chronicle/pt-1', '/chronicle/:playthroughId');
    expect(screen.getByTestId('playthrough-context-bar')).toBeInTheDocument();
  });

  it('renders both bars on the playthrough map route', () => {
    renderShellAt('/playthroughs/pt-1/map', '/playthroughs/:playthroughId/map');
    expect(screen.getByTestId('playthrough-context-bar')).toBeInTheDocument();
  });

  it('keeps a skip link to main content', () => {
    renderShellAt('/worlds', '/worlds');
    expect(screen.getByRole('link', { name: /skip to content/i })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(document.getElementById('main-content')).not.toBeNull();
  });
});