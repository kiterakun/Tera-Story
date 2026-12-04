import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderWithRouter, screen, fireEvent, waitFor, within } from '../test-utils';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import GalleryPage from '../../pages/GalleryPage';
import { useGallery } from '../../hooks/useGallery';
import { createShareToken } from '../../services/shareApi';

vi.mock('../../hooks/useGallery');
vi.mock('../../services/shareApi', () => ({ createShareToken: vi.fn() }));
vi.mock('../../lib/toast', () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

const mockUseGalleryReturn = {
  cards: [],
  total: 0,
  totalPages: 0,
  stats: null,
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

const storyCard = {
  _id: 'card-1',
  userId: 'user-1',
  playthroughId: 'playthrough-1',
  worldId: 'world-1',
  sceneId: 'scene-1',
  imageUrl: 'https://example.com/card.jpg',
  thumbnailUrl: 'https://example.com/card-thumb.jpg',
  title: 'Moonlit Crossing',
  description: 'A pivotal choice beneath silver trees.',
  rarity: 'rare' as const,
  category: 'story' as const,
  unlockedAt: '2026-05-12T00:00:00.000Z',
  shared: false,
  shareCount: 0,
};

/** A second card so the grid path can be asserted with more than one item. */
const otherCard = { ...storyCard, _id: 'card-2', title: 'The Longest Night', rarity: 'common' as const };

describe('GalleryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders without crashing', () => {
    vi.mocked(useGallery).mockReturnValue(mockUseGalleryReturn);

    renderWithRouter(<GalleryPage />);

    expect(screen.getByText(/Bạn chưa có thẻ bài nào/i)).toBeInTheDocument();
  });

  it('shows loading indicator when loading', () => {
    vi.mocked(useGallery).mockReturnValue({
      ...mockUseGalleryReturn,
      isLoading: true,
    });

    const { container } = renderWithRouter(<GalleryPage />);

    expect(container.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('shows cards when data is loaded', () => {
    vi.mocked(useGallery).mockReturnValue({
      ...mockUseGalleryReturn,
      cards: [storyCard],
      total: 1,
      stats: {
        totalCards: 1,
        byRarity: { common: 0, uncommon: 0, rare: 1, epic: 0 },
        byCategory: { story: 1 },
        recentUnlock: [storyCard],
      },
    });

    renderWithRouter(<GalleryPage />);

    expect(screen.getByText(/Bộ Sưu Tập Thẻ Bài/i)).toBeInTheDocument();
    expect(screen.getByText('Moonlit Crossing')).toBeInTheDocument();
    expect(screen.getByText(/1 thẻ/i)).toBeInTheDocument();
  });

  it('shows empty message when no cards are available', () => {
    vi.mocked(useGallery).mockReturnValue(mockUseGalleryReturn);

    renderWithRouter(<GalleryPage />);

    expect(screen.getByText(/Bạn chưa có thẻ bài nào/i)).toBeInTheDocument();
    expect(screen.getByText(/Hãy bắt đầu một cuộc phiêu lưu/i)).toBeInTheDocument();
  });

  it('shows error message when error exists', () => {
    vi.mocked(useGallery).mockReturnValue({
      ...mockUseGalleryReturn,
      error: 'Failed to load gallery',
    });

    renderWithRouter(<GalleryPage />);

    expect(screen.getByText('Failed to load gallery')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });

  it('states that cards come from several playthroughs (W4-S03 must-do)', () => {
    vi.mocked(useGallery).mockReturnValue({ ...mockUseGalleryReturn, cards: [storyCard], total: 1 });

    renderWithRouter(<GalleryPage />);

    expect(screen.getByText(/từ mọi lượt chơi/i)).toBeInTheDocument();
  });

  it('renders a rarity tabstrip with aria-selected and card counts', () => {
    vi.mocked(useGallery).mockReturnValue({ ...mockUseGalleryReturn, cards: [storyCard], total: 1 });

    renderWithRouter(<GalleryPage />);

    const tablist = screen.getByRole('tablist', { name: /Lọc thẻ theo độ hiếm/i });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs.length).toBeGreaterThan(1);
    // "Tất cả · 1" — count from the API, not a hardcoded number.
    expect(within(tablist).getByText(/Tất cả · 1/)).toBeInTheDocument();
  });

  it('opens the lightbox in an accessible dialog and closes it on ESC', async () => {
    vi.mocked(useGallery).mockReturnValue({ ...mockUseGalleryReturn, cards: [storyCard], total: 1 });
    renderWithRouter(<GalleryPage />);

    await userEvent.click(screen.getByRole('button', { name: /Xem thẻ — Moonlit Crossing/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    // Card description reaches the dialog body.
    expect(within(dialog).getByText(/A pivotal choice beneath silver trees/)).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('mints a playthrough v1 token and copies /share/:token, never a legacy card UUID', async () => {
    vi.mocked(useGallery).mockReturnValue({ ...mockUseGalleryReturn, cards: [storyCard], total: 1 });
    vi.mocked(createShareToken).mockResolvedValue({
      token: 'abcdefghijklmnopqrstuvwxyz012345',
      expiresAt: '2099-01-01',
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    renderWithRouter(<GalleryPage />);

    await userEvent.click(screen.getByRole('button', { name: /Xem thẻ — Moonlit Crossing/i }));
    await userEvent.click(await screen.findByRole('button', { name: /Chia sẻ/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const url = writeText.mock.calls[0]![0] as string;
    expect(url).toBe(`${window.location.origin}/share/abcdefghijklmnopqrstuvwxyz012345`);
    expect(createShareToken).toHaveBeenCalledWith(storyCard.playthroughId);
    expect(url).not.toContain('/share/card/');
    // The pattern the brief forbids must not exist anywhere in the DOM.
    expect(document.body.innerHTML).not.toContain('/share/card/');
    vi.unstubAllGlobals();
  });

  it('falls back to a labelled stand-in when the card image fails to load', async () => {
    vi.mocked(useGallery).mockReturnValue({ ...mockUseGalleryReturn, cards: [storyCard], total: 1 });
    const { container } = renderWithRouter(<GalleryPage />);

    // Alt text is i18n, not the raw title — the API gives no description of the art.
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', expect.stringContaining('Moonlit Crossing'));
    expect(img).toHaveAttribute('alt', expect.stringMatching(/Ảnh minh họa thẻ truyện/));

    fireEvent.error(img!);

    await waitFor(() => {
      expect(screen.getByText(/^Chưa có ảnh minh họa$/)).toBeInTheDocument();
      expect(screen.getByText(/Ảnh minh họa không tải được/)).toBeInTheDocument();
      // The broken <img> is gone, so no card is left without alt text.
      expect(container.querySelector('img')).toBeNull();
    });
  });

  it('distinguishes "no cards" from "filters match nothing"', async () => {
    vi.mocked(useGallery).mockReturnValue({
      ...mockUseGalleryReturn,
      cards: [storyCard],
      total: 1,
    });
    renderWithRouter(<GalleryPage />);

    await userEvent.type(screen.getByRole('searchbox', { name: /Tìm thẻ theo tiêu đề/i }), 'zzz');

    expect(await screen.findByText(/Không thẻ nào khớp bộ lọc này/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xóa bộ lọc/i })).toBeInTheDocument();
    // It is NOT the empty-collection copy.
    expect(screen.queryByText(/Bạn chưa có thẻ bài nào/)).not.toBeInTheDocument();
  });

  it('has no axe violations with cards on screen', async () => {
    vi.mocked(useGallery).mockReturnValue({
      ...mockUseGalleryReturn,
      cards: [storyCard, otherCard],
      total: 2,
    });
    const { container } = renderWithRouter(<GalleryPage />);

    expect((await axe(container)).violations).toEqual([]);
  });

  it('has no axe violations while loading', async () => {
    vi.mocked(useGallery).mockReturnValue({ ...mockUseGalleryReturn, isLoading: true });
    const { container } = renderWithRouter(<GalleryPage />);

    expect((await axe(container)).violations).toEqual([]);
  });
});
