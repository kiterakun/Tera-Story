import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, within } from '@testing-library/react';
import WorldListPage from '../../pages/WorldListPage';
import { fromWireTheme } from '../../utils/themeBridge';
import { renderWithRouter, screen } from '../test-utils';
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

vi.mock('../../components/landing/valleyScene', () => ({ createValleyScene: () => vi.fn() }));

const dailyState = {
  dailyStatus: {
    todayClaimed: false,
    currentStreak: 3,
    longestStreak: 5,
    weekProgress: [true, true, false, false, false, false, false],
    monthCheckIns: [],
    streakFreezesAvailable: 1,
    dailyQuests: [
      {
        _id: 'q1',
        questType: 'read_scenes',
        progress: 2,
        target: 2,
        completed: true,
        claimed: false,
        xpReward: 50,
      },
    ],
    nextResetTime: '',
  },
  loading: false,
  error: null,
  fetchStatus: vi.fn().mockResolvedValue(undefined),
  claimDaily: vi.fn().mockResolvedValue({ xpEarned: 20, streak: 4, bonus: 0, dayNumber: 3 }),
  claimQuest: vi.fn().mockResolvedValue({ xpEarned: 50 }),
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
    setWorlds([]);
  });

  it('renders the hero title and primary create / browse templates links', () => {
    renderWithRouter(<WorldListPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'My Worlds' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create World/i })).toHaveAttribute('href', '/worlds/create');
    expect(screen.getByRole('link', { name: /Browse templates/i })).toHaveAttribute('href', '/worlds/templates');
  });

  it('toggles the hero banner animation pause button', async () => {
    const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode');
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => {} });
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
    try {
      renderWithRouter(<WorldListPage />);

      const pauseBtn = await screen.findByRole('button', { name: /Pause banner animation/i });
      expect(pauseBtn).toBeVisible();
      fireEvent.click(pauseBtn);

      const playBtn = screen.getByRole('button', { name: /Resume banner animation/i });
      expect(playBtn).toBeVisible();
      fireEvent.click(playBtn);
      expect(screen.getByRole('button', { name: /Pause banner animation/i })).toBeVisible();
    } finally {
      context.mockRestore();
      if (decode) Object.defineProperty(HTMLImageElement.prototype, 'decode', decode);
      else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
    }
  });
});

describe('WorldListPage hub strip (W3-S01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setWorlds([]);
  });

  it('mounts the daily check-in strip on the hub and opens the check-in modal', async () => {
    renderWithRouter(<WorldListPage />);
    const checkInBtn = screen.getByRole('button', { name: /Claim Now/i });
    expect(checkInBtn).toBeInTheDocument();

    fireEvent.click(checkInBtn);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Daily Check-In')).toBeInTheDocument();
  });

  it('shows the progression data and opens the level detail modal', async () => {
    renderWithRouter(<WorldListPage />);
    const progressBtn = screen.getByRole('button', { name: /Wanderer/i });
    expect(progressBtn).toBeInTheDocument();

    fireEvent.click(progressBtn);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Level & Progress')).toBeInTheDocument();
  });

  it('opens the daily quests modal from the strip', async () => {
    renderWithRouter(<WorldListPage />);
    const questsBtn = screen.getByRole('button', { name: /Quests.*1 claimable/i });
    fireEvent.click(questsBtn);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('+50 XP')).toBeInTheDocument();
  });

  it('renders a world card as a link to its detail route (never direct to reader)', () => {
    setWorlds([staleWorld]);
    renderWithRouter(<WorldListPage />);
    const link = screen.getByRole('link', { name: /Old World/ });
    expect(link).toHaveAttribute('href', '/worlds/w1');
  });
});

describe('fromWireTheme', () => {
  it('maps all 5 approved themes 1:1 and keeps legacy theme fallbacks', () => {
    expect(fromWireTheme('voyage')).toBe('voyage');
    expect(fromWireTheme('ink')).toBe('ink');
    expect(fromWireTheme('sky')).toBe('sky');
    expect(fromWireTheme('ember')).toBe('ember');
    expect(fromWireTheme('astra')).toBe('astra');
    expect(fromWireTheme('mist')).toBe('ink');
    expect(fromWireTheme('library')).toBe('voyage');
    expect(fromWireTheme('dusk')).toBe('ember');
    expect(fromWireTheme('moon')).toBe('astra');
    expect(fromWireTheme('unknown')).toBe('voyage');
  });
});
