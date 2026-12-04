/**
 * FriendsPage (W5-S01).
 *
 * Rules under test:
 * 1. Renders five tabs: friends / requests / blocked / leaderboard / privacy.
 * 2. Mounts the LeaderboardWidget on the leaderboard tab and PrivacySettings
 *    on the privacy tab.
 * 3. Block and unblock go through a focus-trapped confirmation dialog
 *    (window.confirm is gone) and use the id from the row.
 * 4. No axe violations on the default tab.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import FriendsPage from '../../pages/FriendsPage';

const friendsState = vi.hoisted(() => ({
  friends: [] as unknown[],
  blockedUsers: [] as unknown[],
  requests: { incoming: [] as unknown[], outgoing: [] as unknown[] },
  searchResults: [] as unknown[],
  isLoading: false,
  isSearching: false,
  error: null as string | null,
  blockUser: vi.fn().mockResolvedValue(undefined),
  unblockUser: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../hooks/useFriends', () => ({
  useFriends: () => ({
    friends: friendsState.friends,
    blockedUsers: friendsState.blockedUsers,
    requests: friendsState.requests,
    searchResults: friendsState.searchResults,
    isLoading: friendsState.isLoading,
    isSearching: friendsState.isSearching,
    error: friendsState.error,
    fetchFriends: vi.fn(),
    sendRequest: vi.fn(),
    acceptRequest: vi.fn(),
    rejectRequest: vi.fn(),
    removeFriend: vi.fn(),
    blockUser: friendsState.blockUser,
    unblockUser: friendsState.unblockUser,
    searchUsers: vi.fn(),
  }),
}));

const privacyState = vi.hoisted(() => ({
  settings: {
    profileVisibility: 'friends',
    storyVisibility: 'friends',
    achievementVisibility: 'friends',
    allowFriendRequests: true,
    showOnLeaderboard: true,
  } as unknown,
  isLoading: false,
  error: null as string | null,
  setSettings: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('../../hooks/usePrivacySettings', () => ({
  usePrivacySettings: () => privacyState,
}));

vi.mock('../../components/social/LeaderboardWidget', () => ({
  LeaderboardWidget: () => <div data-testid="leaderboard-widget">leaderboard</div>,
}));

vi.mock('../../components/social/PrivacySettings', () => ({
  PrivacySettings: () => <div data-testid="privacy-settings">privacy</div>,
}));

vi.mock('../../lib/toast', () => ({ showSuccess: vi.fn(), showError: vi.fn() }));

vi.mock('../../i18n', () => ({
  useLanguage: () => 'vi',
  useTranslation: () => ({
    common: { level: 'Cấp {count}' },
    friends: {
      title: 'Bạn bè',
      searchPlaceholder: 'Tìm kiếm người chơi...',
      searchResults: 'Kết quả tìm kiếm',
      searching: 'Đang tìm kiếm...',
      minChars: 'Nhập ít nhất 3 ký tự',
      noPlayers: 'Không tìm thấy',
      addFriend: 'Kết bạn',
      noFriends: 'Chưa có bạn bè',
      wantsToFriend: 'Muốn kết bạn',
      sentRequest: 'Đã gửi lời mời',
      accept: 'Chấp nhận',
      reject: 'Từ chối',
      cancel: 'Hủy',
      incoming: 'Đến',
      outgoing: 'Đã gửi',
      noRequests: 'Chưa có lời mời',
      blocked: 'Đã chặn',
      noBlocked: 'Chưa chặn ai',
      unfriend: 'Hủy kết bạn',
      unblock: 'Bỏ chặn',
      requestSent: 'Đã gửi',
      requestAccept: 'Đã chấp nhận',
      requestReject: 'Đã từ chối',
      unfriendSuccess: 'Đã hủy',
      failedToSend: 'Lỗi',
      failedToAccept: 'Lỗi',
      failedToReject: 'Lỗi',
      failedToRemove: 'Lỗi',
      unblocked: 'Đã bỏ chặn',
      failedToUnblock: 'Lỗi',
      block: 'Chặn',
      blockConfirmTitle: 'Chặn người dùng này?',
      blockConfirmMsg: '{name} sẽ không thể xem truyện của bạn.',
      blockConfirmAction: 'Chặn',
      blockedAction: 'Đã chặn',
      failedToBlock: 'Lỗi',
      unblockConfirmTitle: 'Bỏ chặn người dùng này?',
      unblockConfirmMsg: '{name} sẽ xem được truyện của bạn trở lại.',
      unblockConfirmAction: 'Bỏ chặn',
      leaderboardTab: 'Bảng xếp hạng',
      privacyTab: 'Quyền riêng tư',
    },
    worldCreate: { cancel: 'Hủy' },
    gallery: { retry: 'Thử lại' },
    characterCreate: { cancel: 'Hủy' },
    privacySettings: { loadFailed: 'Không tải được' },
    ui: {},
    toast: {},
    worldDetail: {},
    playthrough: {},
  }),
}));

const FRIEND = { _id: 'f1', userId: 'u1', username: 'maik', displayName: 'Mai K.', level: 18 };
const BLOCKED = { _id: 'b1', userId: 'u2', username: 'bad', displayName: 'Bad User', level: 3 };

describe('FriendsPage', () => {
  beforeEach(() => {
    friendsState.friends = [];
    friendsState.blockedUsers = [];
    friendsState.requests = { incoming: [], outgoing: [] };
    friendsState.error = null;
    friendsState.blockUser.mockClear();
    friendsState.unblockUser.mockClear();
  });

  it('renders the five section tabs', () => {
    render(<FriendsPage />);
    expect(screen.getByRole('tab', { name: /Bạn bè/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Đến/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Đã chặn/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Bảng xếp hạng/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Quyền riêng tư/ })).toBeInTheDocument();
  });

  it('mounts the LeaderboardWidget on the leaderboard tab', async () => {
    const user = userEvent.setup();
    render(<FriendsPage />);
    await user.click(screen.getByRole('tab', { name: /Bảng xếp hạng/ }));
    expect(screen.getByTestId('leaderboard-widget')).toBeInTheDocument();
  });

  it('mounts PrivacySettings on the privacy tab', async () => {
    const user = userEvent.setup();
    render(<FriendsPage />);
    await user.click(screen.getByRole('tab', { name: /Quyền riêng tư/ }));
    expect(screen.getByTestId('privacy-settings')).toBeInTheDocument();
  });

  it('confirms block in a focus-trapped modal and blocks the selected user', async () => {
    friendsState.friends = [FRIEND];
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(<FriendsPage />);

    fireEvent.click(screen.getByRole('button', { name: /Chặn/ }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Chặn' }));
    await vi.waitFor(() => expect(friendsState.blockUser).toHaveBeenCalledWith('f1'));
  });

  it('confirms unblock in a modal and unblocks the selected user', async () => {
    friendsState.blockedUsers = [BLOCKED];
    render(<FriendsPage />);

    fireEvent.click(screen.getByRole('tab', { name: /Đã chặn/ }));
    fireEvent.click(screen.getByRole('button', { name: /Bỏ chặn/ }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bỏ chặn' }));
    await vi.waitFor(() => expect(friendsState.unblockUser).toHaveBeenCalledWith('b1'));
  });

  it('has no axe violations on the default tab', async () => {
    const { container } = render(<FriendsPage />);
    expect((await axe(container)).violations).toEqual([]);
  });
});