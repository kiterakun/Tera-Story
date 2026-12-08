import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { useLocation, useNavigate } from 'react-router-dom';
import StoryReaderPage from '../../pages/StoryReaderPage';
import { renderWithRouter, screen, waitFor } from '../test-utils';

// The reader boots into the LoadingSkeleton state (getStoryState resolves with
// empty chapters). GamePanel is mocked to a marker so we can assert it opens.
// useNavigate/useLocation stay REAL: the panel now syncs from the router hash,
// so the tests drive actual MemoryRouter navigation like the segment tabs do.
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...(actual as object),
    useParams: () => ({ playthroughId: 'test-playthrough-id' }),
  };
});

/** Shows the router hash so tests can assert where navigation landed. */
function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="loc-hash">{loc.hash}</div>;
}

/** Stand-ins for the AppHeader Reader/Game segment tabs (same hrefs). */
function TabButtons() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/play/test-playthrough-id#section-game')}>
        tab-game
      </button>
      <button type="button" onClick={() => navigate('/play/test-playthrough-id')}>
        tab-reader
      </button>
    </>
  );
}

vi.mock('../../lib/toast', () => ({ showSuccess: vi.fn(), showError: vi.fn() }));
vi.mock('../../hooks/useChapterGeneration', () => ({
  useChapterGeneration: () => ({
    isGenerating: false,
    isRetryingTools: false,
    isStreaming: false,
    streamingText: '',
    streamPhase: null,
    generationState: null,
    isAwaitingUser: false,
    error: null,
    generateChapter: vi.fn(),
    generateChapterStream: vi.fn(),
    retryChapter: vi.fn(),
    retryTools: vi.fn(),
    resumeChapter: vi.fn(),
    setGenerationState: vi.fn(),
    clearError: vi.fn(),
  }),
}));
vi.mock('../../hooks/useSSE', () => ({ useSSE: () => ({ isConnected: false }) }));
vi.mock('../../hooks/useProgression', () => ({
  useProgression: () => ({ progress: null, refetch: vi.fn() }),
}));
vi.mock('../../hooks/useWhispers', () => ({
  useWhispers: () => ({ data: null, isLoading: false, error: null, markViewed: vi.fn() }),
}));
vi.mock('../../services/storyApi', () => ({
  getStoryState: vi.fn().mockResolvedValue({ chapters: [], choices: [], isNewGame: false }),
  summarizeArc: vi.fn(),
}));
vi.mock('../../services/playthroughApi', () => ({
  listRelationships: vi.fn().mockResolvedValue([]),
  listConsequences: vi.fn().mockResolvedValue([]),
  getActiveCombat: vi.fn().mockResolvedValue(null),
}));

// Heavy / leaf components — stubbed so the test targets the floating Game button.
vi.mock('../../components/StoryContent', () => ({ StoryContent: () => <div>StoryContent</div> }));
vi.mock('../../components/ChoiceCards', () => ({ ChoiceCards: () => <div>ChoiceCards</div> }));
vi.mock('../../components/CombatPanel', () => ({ CombatPanel: () => <div>CombatPanel</div> }));
vi.mock('../../components/ConsequenceFlashback', () => ({ ConsequenceFlashback: () => <div>ConsequenceFlashback</div> }));
vi.mock('../../components/RetryImageButton', () => ({ RetryImageButton: () => <div>RetryImageButton</div> }));
vi.mock('../../components/StoryNavigation', () => ({ StoryNavigation: () => <div>StoryNavigation</div> }));
vi.mock('../../components/TypewriterText', () => ({ TypewriterText: () => <span>typewriter</span> }));
vi.mock('../../components/LoadingSkeleton', () => ({ LoadingSkeleton: () => <div>Loading...</div> }));
vi.mock('../../components/ChapterNav', () => ({ default: () => null }));
vi.mock('../../components/EventLogPanel', () => ({ EventLogPanel: () => null }));
vi.mock('../../components/progression/LevelUpModal', () => ({ LevelUpModal: () => null }));
vi.mock('../../components/EntityDetailModal', () => ({ EntityDetailModal: () => null }));
vi.mock('../../components/RelationshipWebModal', () => ({ RelationshipWebModal: () => null }));
vi.mock('../../components/echoes/EchoList', () => ({ EchoList: () => null }));
vi.mock('../../components/whispers/WhispersModal', () => ({ WhispersModal: () => null }));
vi.mock('../../components/story-reader', () => ({
  ProtagonistGuard: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ReaderHeader: () => null,
  ReaderContent: () => null,
  ReaderMobileNav: () => null,
}));
vi.mock('../../components/game/GamePanel', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div data-testid="game-panel">game</div> : null),
}));

vi.mock('../../utils/url', () => ({ getImageUrl: (path: string) => path }));
vi.mock('../../stores/authStore', () => ({
  useAuthStore: (selector?: (s: { token: string | null }) => unknown) =>
    typeof selector === 'function' ? selector({ token: null }) : { token: null },
}));
vi.mock('../../stores/storyStore', () => {
  const state = {
    currentPlaythrough: { _id: 'test-playthrough-id', name: 'Test', lastActiveAt: null },
    characters: [{ _id: 'c1', name: 'Hero', role: 'protagonist', status: 'active', dynamicStats: [] }],
    arcs: [],
    items: [],
    specialItems: [],
    organizations: [],
    isLoading: false,
    fetchPlaythrough: vi.fn().mockResolvedValue(undefined),
    fetchCharacters: vi.fn().mockResolvedValue(undefined),
    fetchArcs: vi.fn().mockResolvedValue(undefined),
    fetchItems: vi.fn().mockResolvedValue(undefined),
    fetchSpecialItems: vi.fn().mockResolvedValue(undefined),
    fetchOrganizations: vi.fn().mockResolvedValue(undefined),
    invalidateCharacters: vi.fn(),
    invalidateItems: vi.fn(),
    invalidateSpecialItems: vi.fn(),
    createCharacter: vi.fn(),
    refreshAll: vi.fn(),
  };
  return { useStoryStore: vi.fn((selector) => selector(state)) };
});
vi.mock('../../stores/settingsStore', () => {
  const state = { settings: { language: 'en' }, isLoading: false };
  return { useSettingsStore: vi.fn((selector) => selector(state)) };
});
vi.mock('../../i18n', () => ({
  useLanguage: () => 'en',
  useTranslation: () => ({
    storyReader: {
      rpgPanel: 'Game menu',
      storyNavigation: 'Chapters',
      statsTab: 'Stats',
      inventoryTab: 'Inventory',
      abilitiesTab: 'Abilities',
      relationshipsTab: 'Relationships',
    },
    map: { title: 'Map' },
    context: { playthroughTools: 'Reader tools', game: 'Game board' },
    eventLog: { title: 'Event log' },
    echoes: { indicatorTitle: 'Echoes' },
    whispers: { title: 'Whispers' },
    toast: {},
    characterPanel: {},
    relationship: {},
  }),
}));

describe('StoryReaderPage — Game menu button', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/play/test-playthrough-id');
    window.location.hash = '';
  });
  afterEach(() => {
    window.location.hash = '';
  });

  it('opens the game panel when the router location carries #section-game (header Game tab contract)', async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <LocationProbe />
        <TabButtons />
        <StoryReaderPage />
      </>,
      { initialEntries: ['/play/test-playthrough-id'] },
    );

    // The dock no longer carries a Game button — the header Game tab owns
    // that entry point; it navigates to #section-game, which the reader
    // observes (same contract as the tab switch test below).
    await user.click(screen.getByRole('button', { name: 'tab-game' }));

    expect(await screen.findByTestId('game-panel')).toBeInTheDocument();
    // Router pushState writes the hash without any anchor scroll (the old
    // `location.hash = ...` jumped to the top of the reader).
    expect(screen.getByTestId('loc-hash')).toHaveTextContent('#section-game');
  });

  it('segment tabs switch the panel: Game opens it, Reader closes it', async () => {
    // Regression: the panel synced from a window `hashchange` listener, but
    // React Router tab links navigate via pushState (no hashchange ever
    // fires) — Reader and Game tabs both left the plain reader page up.
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <TabButtons />
        <StoryReaderPage />
      </>,
      { initialEntries: ['/play/test-playthrough-id'] },
    );

    await user.click(await screen.findByRole('button', { name: 'tab-game' }));
    expect(await screen.findByTestId('game-panel')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'tab-reader' }));
    await waitFor(() => {
      expect(screen.queryByTestId('game-panel')).not.toBeInTheDocument();
    });
  });

  it('opens the game panel on deep-link arrival with #section-game', async () => {
    renderWithRouter(<StoryReaderPage />, {
      initialEntries: ['/play/test-playthrough-id#section-game'],
    });

    expect(await screen.findByTestId('game-panel')).toBeInTheDocument();
  });
});