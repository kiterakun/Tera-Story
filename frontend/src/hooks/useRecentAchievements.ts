import { useState, useEffect, useCallback } from 'react';
import * as achievementApi from '../services/achievementApi';

export interface RecentUnlock {
  /** Backend can return `null` for an achievement that was deleted. */
  key: string | null;
  name: { en: string; vi: string } | null;
  rarity: string | null;
  xpReward: number | null;
  unlockedAt: string | null;
}

/**
 * Recent unlocks via `GET /achievements/recent` — the polling/fallback
 * source for level/achievement updates. The user-level SSE channel
 * (`/api/events/user`) is not opened by the client, so this endpoint is
 * the reliable way to surface the last N unlocks. We never invent a live
 * feed; we show what the endpoint actually returns.
 */
export function useRecentAchievements() {
  const [recent, setRecent] = useState<RecentUnlock[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await achievementApi.fetchRecentAchievements();
      const rows = Array.isArray(res.data?.recent) ? res.data.recent : [];
      setRecent(
        rows.map((row) => ({
          key: row.achievement?.key ?? null,
          name: row.achievement?.name ?? null,
          rarity: row.achievement?.rarity ?? null,
          xpReward: row.achievement?.xpReward ?? null,
          unlockedAt: row.unlockedAt ?? null,
        })),
      );
    } catch {
      // A missing recent list must not break the page: the grid is the
      // primary content, this strip is context only.
      setError('Failed to load recent unlocks');
      setRecent([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return { recent, isLoading, error, refetch: fetch };
}