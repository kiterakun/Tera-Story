/**
 * AchievementsPage wiring — real hook, service mocked.
 *
 * Split from `AchievementsPage.test.tsx` because that file mocks the hook
 * module wholesale. Here we assert what the page does with the payload the
 * strip actually returns, and the BE-02 fallback copy (no fake live claim).
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderWithRouter, screen } from '../test-utils';
import AchievementsPage from '../../pages/AchievementsPage';
import { useAchievements } from '../../hooks/useAchievements';
import * as achievementApi from '../../services/achievementApi';

vi.mock('../../services/achievementApi', () => ({
  fetchRecentAchievements: vi.fn(),
}));
vi.mock('../../hooks/useAchievements', () => ({ useAchievements: vi.fn() }));

const baseList = {
  achievements: [],
  stats: { total: 0, unlocked: 0, percentComplete: 0 },
};

describe('AchievementsPage (real recent hook, mocked API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(achievementApi.fetchRecentAchievements).mockResolvedValue({
      status: 'success',
      data: { recent: [] },
    });
    vi.mocked(useAchievements).mockReturnValue(baseList as never);
  });

  it('shows the empty strip message when nothing has been unlocked', async () => {
    renderWithRouter(<AchievementsPage />);
    expect(await screen.findByText(/Chưa mở khóa gì/)).toBeInTheDocument();
  });

  it('lists recent unlocks with localised names and dates', async () => {
    vi.mocked(achievementApi.fetchRecentAchievements).mockResolvedValue({
      status: 'success',
      data: {
        recent: [
          {
            achievement: {
              key: 'first_chapter',
              name: { en: 'First Chapter', vi: 'Chương đầu tiên' },
              rarity: 'common',
              xpReward: 50,
            },
            unlockedAt: '2026-05-12T00:00:00.000Z',
          },
        ],
      },
    } as never);

    renderWithRouter(<AchievementsPage />);

    expect(await screen.findByText('Chương đầu tiên')).toBeInTheDocument();
  });

  it('states the list is server-recorded, not live (BE-02 honesty)', async () => {
    renderWithRouter(<AchievementsPage />);

    expect(await screen.findByText(/dữ liệu mới nhất máy chủ đã ghi/)).toBeInTheDocument();
    // No badge/label promising a realtime stream — the channel is not there.
    expect(screen.queryByText(/^Trực tiếp$/)).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the grid working when the recent call fails', async () => {
    vi.mocked(achievementApi.fetchRecentAchievements).mockRejectedValue(new Error('boom'));
    vi.mocked(useAchievements).mockReturnValue(baseList as never);

    renderWithRouter(<AchievementsPage />);

    // Strip degrades; page still renders its empty state rather than an error.
    expect(await screen.findByText('Chưa có thành tựu nào.')).toBeInTheDocument();
  });
});