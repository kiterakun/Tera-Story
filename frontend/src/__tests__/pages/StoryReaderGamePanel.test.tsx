import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import StoryReaderPage from '../../pages/StoryReaderPage';
import { renderWithRouter, screen } from '../test-utils';

// The reader boots into the LoadingSkeleton state (getStoryState resolves with
// empty chapters). GamePanel is mocked to a marker so we can assert it opens.
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...(actual as object),
    useParams: () => ({ playthroughId: 'test-playthrough-id' }),
    useNavigate: () => vi.fn(),
  };
});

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
    context: { playthroughTools: 'Reader tools' },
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

  it('opens the game panel via history.pushState (no anchor scroll)', async () => {
    const user = userEvent.setup();
    // pushState writes the hash without the browser scrolling to the
    // #section-game anchor (the old `location.hash = ...` jumped to the top).
    const pushSpy = vi.spyOn(window.history, 'pushState');
    renderWithRouter(<StoryReaderPage />, {
      initialEntries: ['/play/test-playthrough-id'],
    });

    await user.click(await screen.findByRole('button', { name: 'Game menu' }));

    expect(await screen.findByTestId('game-panel')).toBeInTheDocument();
    expect(pushSpy).toHaveBeenCalledWith(null, '', expect.stringContaining('#section-game'));
    pushSpy.mockRestore();
  });
});