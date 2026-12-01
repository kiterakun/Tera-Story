/**
 * GalleryPage wiring tests that need the REAL `useGallery` (the API is
 * mocked at the service layer instead). Kept apart from
 * `GalleryPage.test.tsx`, which mocks the hook module wholesale — mixing
 * the two in one file would force the hook mock onto these cases too.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { renderWithRouter, screen, waitFor } from '../test-utils';
import userEvent from '@testing-library/user-event';
import GalleryPage from '../../pages/GalleryPage';
import * as galleryApi from '../../services/galleryApi';

vi.mock('../../services/galleryApi');
vi.mock('../../lib/toast', () => ({ showSuccess: vi.fn(), showError: vi.fn() }));

const card = {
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

const otherCard = { ...card, _id: 'card-2', title: 'The Longest Night', rarity: 'common' as const };

describe('GalleryPage (real hook, mocked API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(galleryApi.fetchGallery).mockResolvedValue({
      status: 'success',
      data: {
        cards: [card, otherCard],
        total: 2,
        page: 1,
        totalPages: 1,
        stats: { total: 2, common: 1, uncommon: 0, rare: 1, epic: 0 },
      },
    } as never);
    vi.mocked(galleryApi.fetchGalleryStats).mockResolvedValue({
      status: 'success',
      data: {
        totalCards: 2,
        byRarity: { common: 1, rare: 1 },
        byCategory: { story: 2 },
        recentUnlock: [],
      },
    } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the empty state, not an error, when the API returns zero cards', async () => {
    vi.mocked(galleryApi.fetchGallery).mockResolvedValue({
      status: 'success',
      data: { cards: [], total: 0, page: 1, totalPages: 0, stats: { total: 0, common: 0, uncommon: 0, rare: 0, epic: 0 } },
    } as never);

    renderWithRouter(<GalleryPage />);

    expect(await screen.findByText(/Bạn chưa có thẻ bài nào/i)).toBeInTheDocument();
    expect(screen.queryByText(/Thử lại/i)).not.toBeInTheDocument();
  });

  it('shows the error state with a retry when the request fails', async () => {
    vi.mocked(galleryApi.fetchGallery).mockRejectedValue(new Error('boom'));

    renderWithRouter(<GalleryPage />);

    expect(await screen.findByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });

  it('filters by keyword client-side — no refetch, no keyword param', async () => {
    renderWithRouter(<GalleryPage />);

    await waitFor(() => expect(screen.getByText('Moonlit Crossing')).toBeInTheDocument());
    expect(screen.getByText('The Longest Night')).toBeInTheDocument();
    const callsBefore = vi.mocked(galleryApi.fetchGallery).mock.calls.length;

    await userEvent.type(screen.getByRole('searchbox', { name: /Tìm thẻ theo tiêu đề/i }), 'night');

    await waitFor(() => expect(screen.queryByText('Moonlit Crossing')).not.toBeInTheDocument());
    expect(screen.getByText('The Longest Night')).toBeInTheDocument();
    expect(vi.mocked(galleryApi.fetchGallery).mock.calls.length).toBe(callsBefore);
    expect(vi.mocked(galleryApi.fetchGallery).mock.calls.at(-1)![0]).not.toHaveProperty('keyword');
  });

  it('switching rarity tab refetches with the rarity param', async () => {
    renderWithRouter(<GalleryPage />);

    await waitFor(() => expect(screen.getByText('Moonlit Crossing')).toBeInTheDocument());
    await userEvent.click(screen.getByRole('tab', { name: /Sử thi/ }));

    await waitFor(() =>
      expect(vi.mocked(galleryApi.fetchGallery).mock.calls.at(-1)![0]).toMatchObject({ rarity: 'epic' }),
    );
  });
});