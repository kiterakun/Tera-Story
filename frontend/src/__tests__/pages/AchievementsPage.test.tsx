import { describe, expect, it, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import AchievementsPage from '../../pages/AchievementsPage';
import { renderWithRouter, screen, within, fireEvent, waitFor } from '../test-utils';

vi.mock('../../hooks/useAchievements', () => ({
  useAchievements: vi.fn(),
}));

// The recent-unlock strip has its own hook; it is context only, so the page
// tests keep it empty and cover its own behaviour in the wiring test.
vi.mock('../../hooks/useRecentAchievements', () => ({
  useRecentAchievements: () => ({ recent: [], isLoading: false, error: null, refetch: vi.fn() }),
}));

import { useAchievements } from '../../hooks/useAchievements';
import type { AchievementWithProgress } from '../../services/achievementApi';

const mockAchievement: AchievementWithProgress = {
  _id: 'ach-1',
  key: 'test_ach',
  name: { en: 'Test', vi: 'Kiểm tra' },
  description: { en: 'Test desc', vi: 'Mô tả' },
  icon: 'star',
  category: 'milestone',
  rarity: 'common',
  hidden: false,
  unlocked: true,
  unlockedAt: '2026-05-12T00:00:00.000Z',
  progress: 1,
  unlockCriteria: { type: 'count', field: 'scenes', threshold: 1 },
  xpReward: 50,
  sortOrder: 1,
};

const defaultMockReturn = {
  achievements: [] as AchievementWithProgress[],
  stats: { total: 0, unlocked: 0, percentComplete: 0 },
  isLoading: true,
  error: null as string | null,
  refetch: vi.fn(),
};

beforeEach(() => {
  vi.mocked(useAchievements).mockReturnValue({ ...defaultMockReturn, refetch: vi.fn() });
});

describe('AchievementsPage', () => {
  it('renders without crashing', () => {
    renderWithRouter(<AchievementsPage />);
    // Loading state renders spinner
    const spinners = document.querySelectorAll('.animate-spin');
    expect(spinners.length).toBeGreaterThan(0);
  });

  it('shows loading state with spinner', () => {
    renderWithRouter(<AchievementsPage />);
    // 1 spinner element
    const spinners = document.querySelectorAll('.animate-spin');
    expect(spinners.length).toBe(1);
  });

  it('shows achievements when loaded', () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [mockAchievement],
      stats: { total: 1, unlocked: 1, percentComplete: 100 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    // Stats summary
    expect(screen.getByText('Thành Tựu')).toBeInTheDocument();
    expect(screen.getByText('Đã mở khóa 1/1 (100%)')).toBeInTheDocument();

    // Achievement card visible
    expect(screen.getByText('Kiểm tra')).toBeInTheDocument();
    expect(screen.getByText('Mô tả')).toBeInTheDocument();
    expect(screen.getByText('+50 XP')).toBeInTheDocument();
  });

  it('shows empty state when no achievements', () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [],
      stats: { total: 0, unlocked: 0, percentComplete: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    expect(screen.getByText('Chưa có thành tựu nào.')).toBeInTheDocument();
    expect(screen.getByText('Bắt đầu chơi hoặc hoàn thành nhiệm vụ để nhận được chúng.')).toBeInTheDocument();
  });

  it('shows category filter tabs', () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [mockAchievement],
      stats: { total: 1, unlocked: 1, percentComplete: 100 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    // "All" filter + 6 category tabs — tabs, per Design/achievements.html.
    const tablist = screen.getByRole('tablist', { name: /Lọc thành tựu theo nhóm/i });
    expect(within(tablist).getByRole('tab', { name: 'Tất cả' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: 'Khám phá' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: 'Chiến đấu' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: 'Sưu tập' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: 'Cột mốc' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: 'Ẩn' })).toBeInTheDocument();
  });

  it('shows stats summary when achievements loaded', () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [mockAchievement, { ...mockAchievement, _id: 'ach-2', key: 'ach_2', unlocked: false, unlockedAt: null }],
      stats: { total: 5, unlocked: 3, percentComplete: 60 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    expect(screen.getByText('Đã mở khóa 3/5 (60%)')).toBeInTheDocument();
  });

  it('shows error state with retry button', () => {
    const mockRefetch = vi.fn();
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [],
      stats: null,
      isLoading: false,
      error: 'Failed to load achievements',
      refetch: mockRefetch,
    });

    renderWithRouter(<AchievementsPage />);

    expect(screen.getByText('Failed to load achievements')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('shows hidden achievement placeholder for locked hidden achievements', () => {
    const hiddenLocked: AchievementWithProgress = {
      ...mockAchievement,
      _id: 'hidden_1',
      key: 'hidden_one',
      hidden: true,
      unlocked: false,
      unlockedAt: null,
      progress: 0,
      name: { en: 'Secret', vi: 'Bí mật' },
      description: { en: '???', vi: '???' },
    };

    vi.mocked(useAchievements).mockReturnValue({
      achievements: [hiddenLocked],
      stats: { total: 1, unlocked: 0, percentComplete: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    // The card body and its accessible name both read "Thành tựu ẩn" — the
    // real name must never leak for a hidden achievement.
    expect(screen.getAllByText('Thành tựu ẩn').length).toBeGreaterThan(0);
    expect(screen.queryByText('Bí mật')).not.toBeInTheDocument();
  });

  it('renders the unlock bar as a real progressbar with current/target', () => {
    const partial: AchievementWithProgress = {
      ...mockAchievement,
      _id: 'ach_p',
      key: 'partial',
      unlocked: false,
      unlockedAt: null,
      progress: 3,
      unlockCriteria: { type: 'count', field: 'chapters', threshold: 10 },
    };
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [partial],
      stats: { total: 1, unlocked: 0, percentComplete: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    const bar = screen.getByRole('progressbar', { name: /3\/10 \(30%\)/ });
    expect(bar).toHaveAttribute('aria-valuenow', '30');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByText('3/10')).toBeInTheDocument();
  });

  it('shows a completed (unlocked) achievement at 100%, never 0%', () => {
    // Legacy rows unlocked before progress was persisted can hold progress: 0.
    // A completed achievement must read as full, not "0/10 (0%)".
    const done: AchievementWithProgress = {
      ...mockAchievement,
      _id: 'ach_done',
      key: 'done',
      unlocked: true,
      unlockedAt: '2026-05-12T00:00:00.000Z',
      progress: 0,
      unlockCriteria: { type: 'count', field: 'chapters', threshold: 10 },
    };
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [done],
      stats: { total: 1, unlocked: 1, percentComplete: 100 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    const bar = screen.getByRole('progressbar', { name: /10\/10 \(100%\)/ });
    expect(bar).toHaveAttribute('aria-valuenow', '100');
  });

  it('shows the locked state explicitly, not a "0/undefined" bar', () => {
    const locked: AchievementWithProgress = {
      ...mockAchievement,
      _id: 'ach_l',
      key: 'locked',
      unlocked: false,
      unlockedAt: null,
      progress: 0,
    };
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [locked],
      stats: { total: 1, unlocked: 0, percentComplete: 0 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<AchievementsPage />);

    expect(screen.getByText('Chưa mở khóa')).toBeInTheDocument();
    // No track at all — an empty bar would read as "0 out of nothing".
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('opens the detail modal in an accessible dialog and closes it on ESC', async () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [mockAchievement],
      stats: { total: 1, unlocked: 1, percentComplete: 100 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    renderWithRouter(<AchievementsPage />);

    await userEvent.click(screen.getByRole('button', { name: /Xem thành tựu — Kiểm tra/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('has no axe violations with cards on screen', async () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [mockAchievement],
      stats: { total: 1, unlocked: 1, percentComplete: 100 },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    const { container } = renderWithRouter(<AchievementsPage />);

    expect((await axe(container)).violations).toEqual([]);
  });

  it('has no axe violations in the error state', async () => {
    vi.mocked(useAchievements).mockReturnValue({
      achievements: [],
      stats: null,
      isLoading: false,
      error: 'Failed to load achievements',
      refetch: vi.fn(),
    });
    const { container } = renderWithRouter(<AchievementsPage />);

    expect((await axe(container)).violations).toEqual([]);
  });
});
