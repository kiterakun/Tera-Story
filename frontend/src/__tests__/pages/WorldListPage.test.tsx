import { describe, expect, it, vi, beforeEach } from 'vitest';
import WorldListPage from '../../pages/WorldListPage';
import { renderWithRouter, screen } from '../test-utils';
import userEvent from '@testing-library/user-event';
import { useWorldStore } from '../../stores/worldStore';

vi.mock('../../lib/toast', () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('../../stores/worldStore', () => ({
  useWorldStore: vi.fn(() => ({
    worlds: [],
    currentWorld: null,
    currentWorldTemplates: [],
    isLoading: false,
    fetchWorlds: vi.fn().mockResolvedValue(undefined),
    createFromTemplate: vi.fn(),
    createWorld: vi.fn(),
    updateWorld: vi.fn(),
    deleteWorld: vi.fn(),
  })),
}));

// HubDailyStrip pulls /daily/status, /user/progress on mount. The hub test
// only asserts the world list, so stub the hooks rather than the network.
const dailyState = {
  dailyStatus: {
    todayClaimed: false,
    currentStreak: 3,
    longestStreak: 5,
    weekProgress: [true, true, false, false, false, false, false],
    streakFreezesAvailable: 1,
    dailyQuests: [],
    nextResetTime: '',
  },
  loading: false,
  error: null,
  claimDaily: vi.fn().mockResolvedValue({ xpEarned: 20, streak: 4, bonus: 0, dayNumber: 3 }),
  claimQuest: vi.fn(),
};

const progressionState = {
  progress: {
    xp: 1240,
    level: 12,
    xpToNextLevel: 2000,
    xpProgress: 1240,
    levelTitle: 'Wanderer',
    totalScenesCompleted: 40,
    totalChoicesMade: 88,
    totalCombatWon: 6,
    totalPlaythroughsCompleted: 2,
    totalAchievementsUnlocked: 9,
    recentXpHistory: [],
  },
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

vi.mock('../../hooks/useDaily', () => ({
  useDaily: () => dailyState,
}));

vi.mock('../../hooks/useProgression', () => ({
  useProgression: () => progressionState,
}));

vi.mock('../../stores/settingsStore', () => {
  const state = { settings: { language: 'en' }, isLoading: false };

  return {
    useSettingsStore: vi.fn((selector) => selector(state)),
  };
});

const staleWorld = {
  _id: 'w1',
  name: 'Old World',
  description: 'Created long ago',
  genre: 'fantasy',
  imageUrl: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  resourceTemplates: [{ _id: 'r1', k: 'HP', t: 'pool', v: 100, maxV: 100 }],
};

const freshWorld = { ...staleWorld, _id: 'w2', name: 'Fresh World', createdAt: new Date().toISOString() };

function setWorlds(list: Array<Record<string, unknown>>) {
  vi.mocked(useWorldStore).mockReturnValue({
    worlds: list,
    currentWorld: null,
    currentWorldTemplates: [],
    isLoading: false,
    fetchWorlds: vi.fn().mockResolvedValue(undefined),
    createFromTemplate: vi.fn(),
    createWorld: vi.fn(),
    updateWorld: vi.fn(),
    deleteWorld: vi.fn(),
  } as unknown as ReturnType<typeof useWorldStore>);
}

describe('WorldListPage smoke test', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    renderWithRouter(<WorldListPage />);

    expect(screen.getByText('My Worlds')).toBeInTheDocument();
  });
});

describe('WorldListPage hub strip (W3-S01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mounts the daily check-in strip on the hub', () => {
    renderWithRouter(<WorldListPage />);
    // The button label comes from i18n `daily.claimNow`. Its presence proves
    // DailyCheckInModal + useDaily are wired up (previously dead code).
    expect(screen.getByRole('button', { name: /Claim Now/i })).toBeInTheDocument();
  });

  it('shows the progression panel data', () => {
    renderWithRouter(<WorldListPage />);
    expect(screen.getByText(/Wanderer/)).toBeInTheDocument();
  });

  it('exposes a drafts entry that links to /drafts', () => {
    renderWithRouter(<WorldListPage />);
    expect(screen.getByRole('link', { name: /Open drafts/i })).toHaveAttribute('href', '/drafts');
  });

  it('offers three filter tabs and defaults to all', () => {
    renderWithRouter(<WorldListPage />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBe(3);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('filters the world grid when a filter tab is selected', async () => {
    setWorlds([staleWorld, freshWorld]);
    const user = userEvent.setup();

    renderWithRouter(<WorldListPage />);
    expect(screen.getByText('Old World')).toBeInTheDocument();
    expect(screen.getByText('Fresh World')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Draft/i }));

    expect(screen.queryByText('Old World')).not.toBeInTheDocument();
    expect(screen.getByText('Fresh World')).toBeInTheDocument();
  });

  it('renders a world card as a link to its detail route', () => {
    setWorlds([staleWorld]);
    renderWithRouter(<WorldListPage />);
    expect(screen.getByRole('link', { name: /Old World/ })).toHaveAttribute('href', '/worlds/w1');
  });

  it('keeps the empty state when no world matches the filter', async () => {
    setWorlds([staleWorld]);
    const user = userEvent.setup();
    renderWithRouter(<WorldListPage />);
    await user.click(screen.getByRole('tab', { name: /Draft/i }));
    // Only the stale world exists, so "Draft" yields the empty layout,
    // not a broken grid.
    expect(screen.queryByText('Old World')).not.toBeInTheDocument();
    expect(screen.getByText('No worlds yet')).toBeInTheDocument();
  });
});