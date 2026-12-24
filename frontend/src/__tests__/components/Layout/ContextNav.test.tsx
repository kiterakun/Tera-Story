/**
 * Context navigation contract — the unified AppHeader model.
 *
 * Rules under test:
 * 1. The shell header shows a contextual segment ONLY when Layout resolves
 *    a world/playthrough id from the URL (passed as props — Layout sits
 *    outside <Routes>, so useParams is empty in the shell).
 * 2. Context tools never appear in the global nav row.
 * 3. Every segment tab points at a real route (world map tab → customiser,
 *    never the nonexistent /worlds/:id/map).
 * 4. Mobile playthrough context lives in MobileContextNav (bottom bar).
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppHeader } from '../../../components/Layout/AppHeader';
import { MobileContextNav } from '../../../components/Layout/MobileContextNav';
import { Layout } from '../../../components/Layout/Layout';

vi.mock('../../../stores/authStore', () => ({
  useAuthStore: () => ({ user: { username: 'alice' }, logout: vi.fn() }),
}));
vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: vi.fn(
    (selector?: (s: {
      currentPlaythrough: { _id: string; worldId: string; name: string } | null;
      world: { _id: string; name: string } | null;
    }) => unknown) => {
      const state = {
        currentPlaythrough: { _id: 'pt-store', worldId: 'world-store', name: 'Lượt từ store' },
        world: { _id: 'world-store', name: 'Thế giới cửa hàng' },
      };
      return typeof selector === 'function' ? selector(state) : state;
    },
  ),
}));
vi.mock('../../../stores/uiStore', () => ({
  useUIStore: vi.fn((selector?: (s: { theme: string; setTheme: () => void }) => unknown) =>
    typeof selector === 'function'
      ? selector({ theme: 'voyage', setTheme: vi.fn() })
      : { theme: 'voyage', setTheme: vi.fn() },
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

describe('AppHeader — world context segment', () => {
  it('renders the segment + world title when a world context is present', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', (
      <AppHeader context={{ kind: 'world', id: 'world-1', title: 'Vùng đất sau sương' }} />
    ));
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
    expect(screen.getByText('Vùng đất sau sương')).toBeInTheDocument();
  });

  it('renders no segment without a context', () => {
    renderAt('/worlds', '/worlds', <AppHeader context={null} />);
    expect(screen.queryByTestId('context-segment')).not.toBeInTheDocument();
  });

  it('world map tab goes to the customiser route', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', (
      <AppHeader context={{ kind: 'world', id: 'world-1', title: 'W' }} />
    ));
    const link = screen.getByRole('link', { name: /bản đồ thế giới/i });
    expect(link).toHaveAttribute('href', '/worlds/world-1/map/customize');
  });

  it('offers a back link to the worlds hub', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', (
      <AppHeader context={{ kind: 'world', id: 'world-1', title: 'W' }} />
    ));
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/worlds');
  });

  it('re-clicking the active playthroughs tab scrolls its section into view', async () => {
    // The hash is already #section-playthroughs, so the click changes no URL
    // and the destination page's hash effect cannot re-run — the header must
    // scroll the mounted section itself (first clicks stay page-owned).
    let scrolledId = '';
    const scrollSpy = vi.fn(function (this: Element) { scrolledId = this.id; });
    Element.prototype.scrollIntoView = scrollSpy;
    renderAt('/worlds/world-1#section-playthroughs', '/worlds/:worldId', (
      <>
        <AppHeader context={{ kind: 'world', id: 'world-1', title: 'W' }} />
        <section id="section-playthroughs" />
      </>
    ));

    await userEvent.setup().click(screen.getByRole('link', { name: /lượt chơi/i }));

    expect(scrollSpy).toHaveBeenCalled();
    expect(scrolledId).toBe('section-playthroughs');
  });

  it('segment nav has an accessible name', () => {
    renderAt('/worlds/world-1', '/worlds/:worldId', (
      <AppHeader context={{ kind: 'world', id: 'world-1', title: 'W' }} />
    ));
    const navs = screen.getAllByRole('navigation');
    expect(navs.some((n) => n.getAttribute('aria-label'))).toBe(true);
  });
});

describe('AppHeader — playthrough context segment', () => {
  it('renders the segment + explicit title', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <AppHeader context={{ kind: 'playthrough', id: 'pt-1', title: 'Lượt của Lan' }} />
    ));
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
    expect(screen.getAllByText('Lượt của Lan').length).toBeGreaterThanOrEqual(1);
  });

  it('exposes every playthrough tool with a real href (no navigate(-1) only path)', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <AppHeader context={{ kind: 'playthrough', id: 'pt-1' }} />
    ));
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/play/pt-1');
    expect(hrefs).toContain('/play/pt-1/threads');
    expect(hrefs).toContain('/chronicle/pt-1');
    expect(hrefs).toContain('/playthroughs/pt-1/map');
    // No Game tab in the segment: the Game panel opens from the reader
    // page's floating dock button.
    expect(hrefs).not.toContain('/play/pt-1#section-game');
  });

  it('breadcrumb roots the playthrough context in its world section', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <AppHeader context={{ kind: 'playthrough', id: 'pt-1', title: 'Lượt của Lan' }} />
    ));
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    // The root link is the WORLD's section (from the store), never
    // /worlds/<playthroughId> — that id 404s on the world API.
    expect(hrefs).toContain('/worlds/world-store#section-playthroughs');
    expect(hrefs).not.toContain('/worlds/pt-1');
    expect(screen.getByText('Lượt của Lan')).toBeInTheDocument();
  });

  it('breadcrumb falls back to the store playthrough name', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <AppHeader context={{ kind: 'playthrough', id: 'pt-1' }} />
    ));
    expect(screen.getAllByText('Lượt từ store').length).toBeGreaterThanOrEqual(1);
  });

  it('reads the playthrough name from the store when no title prop is given', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', (
      <AppHeader context={{ kind: 'playthrough', id: 'pt-1' }} />
    ));
    expect(screen.getAllByText('Lượt từ store').length).toBeGreaterThanOrEqual(1);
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

  it('carries no Exit action (the header breadcrumb owns the world exit)', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <MobileContextNav worldId="world-1" />);
    expect(screen.queryByRole('link', { name: /về lượt chơi|back to playthrough|exit/i })).not.toBeInTheDocument();
  });

  it('dims Reader while the Game panel hash is set (dock Game button contract)', () => {
    // Reader and the dock's Game button split /play/:id by #section-game.
    renderAt('/play/pt-1#section-game', '/play/:playthroughId', <MobileContextNav worldId="world-1" />);
    expect(screen.getByRole('link', { name: /^đọc truyện$/i })).not.toHaveAttribute('aria-current');
  });

  it('highlights Reader on the bare play route', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <MobileContextNav worldId="world-1" />);
    expect(screen.getByRole('link', { name: /^đọc truyện$/i })).toHaveAttribute('aria-current', 'page');
  });

  it('every action points at a real playthrough route', () => {
    renderAt('/play/pt-1', '/play/:playthroughId', <MobileContextNav worldId="world-1" />);
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/play/pt-1');
    expect(hrefs).toContain('/play/pt-1/threads');
    expect(hrefs).toContain('/chronicle/pt-1');
    expect(hrefs).toContain('/playthroughs/pt-1/map');
    // No world-exit in the bottom bar — the header breadcrumb owns it.
    expect(hrefs).not.toContain('/worlds/world-1');
    // Game is NOT in the bottom bar — the reader dock owns that entry.
    expect(hrefs).not.toContain('/play/pt-1#section-game');
  });
});

describe('Layout — context gating', () => {
  it('renders no context segment on a user-level route', () => {
    renderShellAt('/worlds', '/worlds');
    expect(screen.queryByTestId('context-segment')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mobile-context-nav')).not.toBeInTheDocument();
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('renders the segment on a world route', () => {
    renderShellAt('/worlds/world-1', '/worlds/:worldId');
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
    expect(screen.queryByTestId('mobile-context-nav')).not.toBeInTheDocument();
  });

  it('renders segment + mobile nav in the reader', () => {
    renderShellAt('/play/pt-1', '/play/:playthroughId');
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-context-nav')).toBeInTheDocument();
  });

  it('renders the segment in the real App composition (Layout OUTSIDE <Routes>)', () => {
    // Regression: Layout sits outside <Routes> in App.tsx, so useParams is
    // empty inside the shell — Layout must pass its URL-resolved ids as
    // props or the segment/mobile nav (and its Map button) never renders.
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
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '');
    expect(hrefs).toContain('/playthroughs/pt-1/map');
  });

  it('renders the segment on /chronicle/:playthroughId', () => {
    renderShellAt('/chronicle/pt-1', '/chronicle/:playthroughId');
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
  });

  it('renders the segment on the playthrough map route', () => {
    renderShellAt('/playthroughs/pt-1/map', '/playthroughs/:playthroughId/map');
    expect(screen.getByTestId('context-segment')).toBeInTheDocument();
  });

  it('keeps a skip link to main content', () => {
    renderShellAt('/worlds', '/worlds');
    expect(screen.getByRole('link', { name: /skip to content|Chuyển đến nội dung chính/i })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(document.getElementById('main-content')).not.toBeNull();
  });
});
