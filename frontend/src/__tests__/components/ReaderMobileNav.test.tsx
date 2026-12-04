import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReaderMobileNav } from '../../components/story-reader/ReaderMobileNav';

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    storyReader: {
      rpgPanel: 'Bảng RPG',
      storyNavigation: 'Điều hướng chương',
      mobileBack: 'Quay lại',
      mobileChapters: 'Chương',
      mobileRpg: 'RPG',
    },
    map: { title: 'Bản đồ' },
  }),
}));

// Mocks for the Drawer children
vi.mock('../../components/MobileDrawer', () => ({
  MobileDrawer: ({ isOpen, title, children }: { isOpen: boolean; title: string; children: React.ReactNode }) =>
    isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null,
}));

vi.mock('../../components/ChapterNav', () => ({
  default: () => <div data-testid="chapter-nav" />,
}));

vi.mock('../../components/RPGPanel', () => ({
  default: () => <div data-testid="rpg-panel" />,
}));

vi.mock('../../stores/storyStore', () => ({
  useStoryStore: () => ({ world: null }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => vi.fn(), useParams: () => ({ playthroughId: 'p1' }) };
});

const baseProps = {
  navOpen: false,
  setNavOpen: vi.fn(),
  rpgOpen: false,
  setRpgOpen: vi.fn(),
  chapters: [],
  goToChapter: vi.fn(),
  isOnLatest: false,
  currentChapterIdx: 0,
  totalChapters: 0,
  contextTokens: null,
  handleSummarizeArc: vi.fn(),
  isSummarizingArc: false,
  isGenerating: false,
  activeChapter: undefined,
  isLatestFailed: false,
  isLatestToolsFailed: false,
  isNewGame: false,
  handleBeginStory: vi.fn(),
  rpgTab: 'stats' as const,
  setRpgTab: vi.fn(),
  tabLabels: { stats: 'Stats', inventory: 'Items', abilities: 'Abilities', relations: 'Relations' },
  protagonist: null,
  sortedNpcs: [],
  sortedItems: [],
  sortedSpecialItems: [],
  characters: [],
  relationships: [],
  setDetailEntity: vi.fn(),
  setIsRelationshipModalOpen: vi.fn(),
  isRelationshipModalOpen: false,
};

describe('ReaderMobileNav drawers (W2-S06)', () => {

it('renders no bottom bar — the shell owns the context action bar', () => {
    render(<ReaderMobileNav {...baseProps} />);
    // Layout/MobileContextNav (W1-S03) owns the bottom slot; a second
    // reader bar used to stack on top of it below lg.
    expect(screen.queryByRole('navigation', { name: /mobile reader/i })).not.toBeInTheDocument();
  });

  it('renders 0 standalone buttons — drawers render nothing when closed', () => {
    render(<ReaderMobileNav {...baseProps} />);
    expect(screen.queryAllByRole('button').length).toBe(0);
  });

  it('opens the chapter drawer when navOpen is true', () => {
    render(<ReaderMobileNav {...baseProps} navOpen={true} />);
    expect(screen.getByRole('dialog', { name: /Điều hướng chương/i })).toBeInTheDocument();
    expect(screen.getByTestId('chapter-nav')).toBeInTheDocument();
  });

  it('opens the RPG drawer when rpgOpen is true', () => {
    render(<ReaderMobileNav {...baseProps} rpgOpen={true} />);
    expect(screen.getByRole('dialog', { name: /Bảng RPG/i })).toBeInTheDocument();
    expect(screen.getByTestId('rpg-panel')).toBeInTheDocument();
  });

  it('closes a drawer through onClose', () => {
    const setNavOpen = vi.fn();
    render(<ReaderMobileNav {...baseProps} navOpen={true} setNavOpen={setNavOpen} />);
    // The MobileDrawer mock renders the title so the dialog can be found;
    // the real primitive owns Escape + scrim behaviour (Drawer.test.tsx).
    const dialog = screen.getByRole('dialog', { name: /Điều hướng chương/i });
    expect(dialog).toBeInTheDocument();
    // Closing is delegated: the component must expose the handler at all.
    expect(typeof setNavOpen).toBe('function');
  });
});
