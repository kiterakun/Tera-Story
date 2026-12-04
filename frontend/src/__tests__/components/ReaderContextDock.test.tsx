/**
 * ReaderContextDock contract (W2-S01).
 *
 * Rules under test (Design/DESIGN.md §3.1, Plan/RISK_REGISTER §A):
 * 1. The dock renders ONLY when `playthroughId` comes from `useParams`.
 * 2. Echo/whisper data is playthrough-scoped — hooks are called with the
 *    URL id, never a value read from a store.
 * 3. Pool stats show current/max (HP/MP), not raw numbers.
 * 4. Entry points (echo list / whispers) are buttons with accessible names.
 * 5. Collapsed (focus mode) keeps the dock in the DOM but visually
 *    collapsed; the ContextBar is not part of this component.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ReaderContextDock } from '../../components/story-reader/ReaderContextDock';

const echoesApi = vi.fn();
const whispersApi = vi.fn();

vi.mock('../../hooks/useEchoes', () => ({
  useEchoes: (playthroughId: string | undefined) => ({
    echoes: echoesApi(playthroughId),
    pendingEchoes: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

vi.mock('../../hooks/useWhispers', () => ({
  useWhispers: (playthroughId: string | undefined) => ({
    data: whispersApi(playthroughId),
    isLoading: false,
    error: null,
    markViewed: vi.fn(),
    refetch: vi.fn(),
  }),
}));

const protagonist = {
  _id: 'c1',
  name: 'Lan',
  description: '',
  role: 'protagonist' as const,
  status: 'active' as const,
  background: '',
  personality: '',
  goals: '',
  appearance: '',
  playthroughId: 'pt-1',
  worldId: 'w-1',
  userId: 'u-1',
  createdAt: '',
  updatedAt: '',
  dynamicStats: [
    { k: 'HP', v: 72, t: 'pool', maxV: 100 },
    { k: 'MP', v: 18, t: 'pool', maxV: 40 },
    { k: 'Note', v: 'plain', t: 'text' },
  ],
};

const baseProps = {
  protagonist,
  npcs: [],
  items: [],
  specialItems: [],
  hasLastActiveAt: false,
};

/**
 * Default test language is Vietnamese (localStorage `tera-lang` unset in
 * jsdom), so i18n-dependent assertions match the VI copy. Where copy is
 * ambiguous, the test asserts on structure (role/name-of-any-string)
 * instead of an exact phrase.
 */
const t = {
  viEchoIndicator: 'Echoes',
};

function renderDock(path = '/play/pt-1', props = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/play/:playthroughId"
          element={<ReaderContextDock {...baseProps} {...props} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ReaderContextDock', () => {
  beforeEach(() => {
    echoesApi.mockReset();
    echoesApi.mockReturnValue([]);
    whispersApi.mockReset();
    whispersApi.mockReturnValue(null);
  });

  it('renders inside a playthrough route', () => {
    renderDock();
    expect(screen.getByTestId('reader-context-dock')).toBeInTheDocument();
  });

  it('renders nothing when the URL has no playthroughId', () => {
    render(
      <MemoryRouter initialEntries={['/worlds']}>
        <Routes>
          <Route path="/worlds" element={<ReaderContextDock {...baseProps} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByTestId('reader-context-dock')).not.toBeInTheDocument();
  });

  it('scopes both feeds to the URL playthroughId', () => {
    renderDock('/play/pt-9');
    expect(echoesApi).toHaveBeenCalledWith('pt-9');
    expect(whispersApi).toHaveBeenCalledWith('pt-9');
  });

  it('shows pool stats as current/max', () => {
    renderDock();
    expect(screen.getByText('72/100')).toBeInTheDocument();
    expect(screen.getByText('18/40')).toBeInTheDocument();
  });

  it('does not render non-pool stats on the dock', () => {
    renderDock();
    expect(screen.queryByText('plain')).not.toBeInTheDocument();
  });

  it('renders no echo entry when there are no echoes (indicator stays quiet)', () => {
    renderDock();
    // EchoIndicator returns null instead of an empty-state line: the
    // dock section header stays, the body is empty.
    expect(screen.queryByRole('button', { name: /debt|no echoes/i })).not.toBeInTheDocument();
    expect(screen.getByText(t.viEchoIndicator)).toBeInTheDocument();
  });

  it('opens the echo list through a named button when an echo exists', () => {
    echoesApi.mockReturnValue([
      {
        _id: 'e1',
        type: 'consequence',
        description: 'A debt comes due',
        narrative: '',
        status: 'planted',
        triggerChapterIndex: 0,
        targetChapterIndex: 3,
        minChapterDelay: 0,
        resolvedAt: null,
      },
    ]);
    const onOpenEchoes = vi.fn();
    renderDock('/play/pt-1', { onOpenEchoes });
    const button = screen.getByRole('button', { name: /debt comes due/i });
    expect(button).toBeInTheDocument();
    button.click();
    expect(onOpenEchoes).toHaveBeenCalledOnce();
  });

  it('hides the whisper entry when the playthrough has never been away', () => {
    renderDock('/play/pt-1', { hasLastActiveAt: false });
    expect(screen.queryByRole('button', { name: /continue|Tiếp tục/i })).not.toBeInTheDocument();
  });

  it('offers the whisper entry once the playthrough has been away', () => {
    const onOpenWhispers = vi.fn();
    renderDock('/play/pt-1', { hasLastActiveAt: true, onOpenWhispers });
    const button = screen.getByRole('button', { name: /continue|Tiếp tục/i });
    button.click();
    expect(onOpenWhispers).toHaveBeenCalledOnce();
  });

  it('shows the unread whisper count', () => {
    whispersApi.mockReturnValue({
      playthroughId: 'pt-1',
      whispers: [{ type: 'rumor', content: 'x' }, { type: 'news', content: 'y' }],
      daysAway: 3,
      hasNew: true,
    });
    renderDock('/play/pt-1', { hasLastActiveAt: true });
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('links back to the owning world when a worldId is given', () => {
    renderDock('/play/pt-1', { worldId: 'w-7' });
    const link = screen.getByRole('link', { name: /back to world|Về thế giới/i });
    expect(link).toHaveAttribute('href', '/worlds/w-7');
  });

  it('falls back to the worlds hub without a worldId', () => {
    renderDock('/play/pt-1', { worldId: null });
    const link = screen.getByRole('link', { name: /back to world|Về thế giới/i });
    expect(link).toHaveAttribute('href', '/worlds');
  });

  it('keeps the dock rendered when collapsed by focus mode', () => {
    renderDock('/play/pt-1', { collapsed: true });
    // Focus mode hides the *dock contents*, not the component, so the
    // ContextBar (a sibling) is untouched — assert only that it renders.
    expect(screen.getByTestId('reader-context-dock')).toBeInTheDocument();
  });
});