/**
 * LeaderboardWidget (W5-S01).
 *
 * Rules under test:
 * 1. Mounts and fetches the default view (scenes · friends · weekly).
 * 2. Switching scope/period/type refetches with the correct `type` and the
 *    normalized `period` (weekly|alltime) — never a stale combination.
 * 3. Renders entries and the localized "my rank" footer without injecting HTML.
 * 4. No axe violations.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { LeaderboardWidget } from '../../../components/social/LeaderboardWidget';

const getLeaderboard = vi.hoisted(() => vi.fn());

vi.mock('../../../services/leaderboardApi', () => ({
  getLeaderboard,
}));

vi.mock('../../../i18n', () => ({
  useLanguage: () => 'vi',
  useTranslation: () => ({
    common: { retry: 'Thử lại' },
    leaderboard: {
      title: 'Bảng xếp hạng',
      myRank: 'Hạng của bạn: {rank}',
      level: 'Cấp {level}',
      metricLabel: 'Chỉ số bảng xếp hạng',
      scopeLabel: 'Phạm vi bảng xếp hạng',
      periodLabel: 'Khung thời gian bảng xếp hạng',
      addFriendsPrompt: 'Thêm bạn bè để xem bảng xếp hạng!',
      noData: 'Chưa có dữ liệu bảng xếp hạng',
      loadFailed: 'Không thể tải bảng xếp hạng',
      friends: 'Bạn bè',
      global: 'Toàn cầu',
      thisWeek: 'Tuần này',
      allTime: 'Tất cả',
      types: { scenes: 'Cảnh', achievements: 'Thành tựu', streak: 'Streak', cards: 'Thẻ bài' },
    },
  }),
}));

const okResult = (entries: unknown[], myRank = 0) => ({
  status: 'success',
  data: { entries, myRank },
});

const ENTRY = {
  rank: 1,
  userId: 'u1',
  username: 'maik',
  displayName: 'Mai K.',
  level: 18,
  value: 42,
};

describe('LeaderboardWidget', () => {
  beforeEach(() => {
    getLeaderboard.mockReset();
    getLeaderboard.mockResolvedValue(okResult([ENTRY], 1));
  });

  it('fetches the default view on mount (scenes · friends · weekly)', async () => {
    render(<LeaderboardWidget />);
    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenCalledWith('scenes', 'friends', 'weekly'),
    );
    expect(await screen.findByText('Mai K.')).toBeInTheDocument();
    expect(screen.getByText('Hạng của bạn: #1')).toBeInTheDocument();
  });

  it('refetches with the right type + normalized period when toggling scope and period', async () => {
    const user = userEvent.setup();
    render(<LeaderboardWidget />);
    await waitFor(() => expect(getLeaderboard).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Toàn cầu' }));
    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenLastCalledWith('scenes', 'global', 'weekly'),
    );

    await user.click(screen.getByRole('button', { name: 'Tất cả' }));
    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenLastCalledWith('scenes', 'global', 'alltime'),
    );

    await user.click(screen.getByRole('tab', { name: 'Streak' }));
    await waitFor(() =>
      expect(getLeaderboard).toHaveBeenLastCalledWith('streak', 'global', 'alltime'),
    );
  });

  it('shows the localized empty prompt for an empty friends board', async () => {
    getLeaderboard.mockResolvedValue(okResult([], 0));
    render(<LeaderboardWidget />);
    expect(await screen.findByText('Thêm bạn bè để xem bảng xếp hạng!')).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = render(<LeaderboardWidget />);
    await screen.findByText('Mai K.');
    expect((await axe(container)).violations).toEqual([]);
  });
});