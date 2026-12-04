/**
 * Recent-unlock fallback for BE-02 — the user-level SSE channel does not
 * reliably reach the browser, so `/achievements/recent` is the honest
 * source instead of a fake live feed. These tests use the real hook with
 * the API mocked at the service layer.
 *
 * The page-level strip assertion lives in `AchievementsPage.wiring.test.tsx`
 * because that file must mock this hook (to keep the grid deterministic) —
 * mocking the hook and asserting the hook's real behaviour in one file is
 * self-contradictory.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useRecentAchievements } from '../../hooks/useRecentAchievements';
import * as achievementApi from '../../services/achievementApi';

// Explicit factory — an auto-mock of this module has proven unreliable in
// this codebase (the implementation never reached the spy).
vi.mock('../../services/achievementApi', () => ({
  fetchRecentAchievements: vi.fn(),
}));

describe('useRecentAchievements', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(achievementApi.fetchRecentAchievements).mockResolvedValue({
      status: 'success',
      data: { recent: [] },
    });
  });

  it('maps the endpoint rows, skipping null achievements', async () => {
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
          // The backend can return a row whose achievement was deleted.
          { achievement: null, unlockedAt: '2026-05-11T00:00:00.000Z' },
        ],
      },
    } as never);

    const { result } = renderHook(() => useRecentAchievements());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.recent).toHaveLength(2);
    expect(result.current.recent[0]).toMatchObject({
      key: 'first_chapter',
      rarity: 'common',
      xpReward: 50,
      unlockedAt: '2026-05-12T00:00:00.000Z',
    });
    // Deleted achievement degrades to a null name, not a crash.
    expect(result.current.recent[1]!.name).toBeNull();
  });

  it('degrades to an empty list on failure instead of throwing', async () => {
    vi.mocked(achievementApi.fetchRecentAchievements).mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useRecentAchievements());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.recent).toEqual([]);
    expect(result.current.error).toBe('Failed to load recent unlocks');
  });

  it('accepts a non-array payload without crashing', async () => {
    vi.mocked(achievementApi.fetchRecentAchievements).mockResolvedValue({
      status: 'success',
      data: {},
    } as never);

    const { result } = renderHook(() => useRecentAchievements());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.recent).toEqual([]);
  });
});