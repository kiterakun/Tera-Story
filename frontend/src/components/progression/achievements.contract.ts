/**
 * Achievements presentation contract — pure helpers + phase derivation.
 *
 * Separated from `useAchievements` for the same reason as
 * `gallery.contract.ts`: page tests mock the hook module wholesale, and an
 * auto-mock turns every export of a mocked module into `vi.fn()`. Any
 * helper living beside the fetch hook would silently return `undefined`
 * and the page would render the wrong state with no error.
 */

import type { AchievementWithProgress } from '../../services/achievementApi';

export type AchievementPhase = 'loading' | 'error' | 'empty' | 'ready';

/**
 * A gallery/achievement list with nothing in it is NOT an error, and a
 * failed fetch MUST NOT look like an empty list.
 */
export function resolveAchievementPhase(
  isLoading: boolean,
  error: string | null,
  count: number,
): AchievementPhase {
  if (isLoading) return 'loading';
  if (error) return 'error';
  if (count === 0) return 'empty';
  return 'ready';
}

export type AchievementLockState = 'unlocked' | 'in-progress' | 'locked' | 'hidden';

/**
 * The four ways an achievement card must read:
 * - hidden: `hidden && !unlocked` — show the placeholder, never the name
 * - unlocked: done, date shown
 * - in-progress: progress > 0 but not there yet — show the bar
 * - locked: nothing yet — show the lock
 */
export function resolveLockState(ach: {
  unlocked: boolean;
  hidden: boolean;
  progress: number;
}): AchievementLockState {
  if (ach.unlocked) return 'unlocked';
  if (ach.hidden) return 'hidden';
  if (ach.progress > 0) return 'in-progress';
  return 'locked';
}

/**
 * Percent of the way to the unlock threshold, clamped to 0–100.
 * A missing or zero threshold is treated as "already there" so the bar
 * shows full rather than dividing by zero into NaN.
 */
export function resolveProgressPercent(progress: number, threshold?: number): number {
  if (!threshold || threshold <= 0) return 100;
  return Math.min(100, Math.max(0, Math.round((progress / threshold) * 100)));
}

/**
 * Whether the bar is worth rendering at all. A locked achievement with no
 * progress must not show an empty track — that reads as "0/unknown" rather
 * than "not started".
 */
export function shouldShowProgressBar(state: AchievementLockState): boolean {
  return state === 'in-progress' || state === 'unlocked';
}

/** Localised name for an achievement, respecting the hidden rule. */
export function resolveLocalizedText(
  value: { en: string; vi: string } | undefined,
  lang: string,
  fallback = '',
): string {
  if (!value) return fallback;
  const key = lang === 'vi' ? 'vi' : 'en';
  return value[key] || value.en || fallback;
}

/** Is this filter's tab the active one? */
export function isCategoryActive(activeCategory: string | undefined, tab: string): boolean {
  if (tab === 'all') return !activeCategory;
  return activeCategory === tab;
}

/** The categories the API actually returns, in display order. */
export const ACHIEVEMENT_CATEGORIES = [
  'exploration',
  'combat',
  'collection',
  'milestone',
  'hidden',
] as const;

export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export const ACHIEVEMENT_STATUSES = ['all', 'unlocked', 'locked', 'in_progress'] as const;
export type AchievementStatus = (typeof ACHIEVEMENT_STATUSES)[number];

/**
 * Client-side grouping for the recent-unlock fallback strip (BE-02: the
 * user-level SSE channel may not reach the browser, so `/achievements/recent`
 * is the honest source instead of a fake live feed).
 */
export function latestUnlockAt(
  achievements: AchievementWithProgress[],
): string | null {
  let latest: string | null = null;
  for (const ach of achievements) {
    if (!ach.unlockedAt) continue;
    if (!latest || ach.unlockedAt > latest) latest = ach.unlockedAt;
  }
  return latest;
}

/** Filter the arrivals client-side when the API params are already applied. */
export function countByStatus(
  achievements: AchievementWithProgress[],
): { unlocked: number; inProgress: number; locked: number } {
  let unlocked = 0;
  let inProgress = 0;
  let locked = 0;
  for (const ach of achievements) {
    const state = resolveLockState(ach);
    if (state === 'unlocked') unlocked += 1;
    else if (state === 'in-progress') inProgress += 1;
    else locked += 1;
  }
  return { unlocked, inProgress, locked };
}

/** Stable key for a card — `key` is the backend's unique achievement key. */
export function achievementId(ach: { _id: string; key: string }): string {
  return ach.key || ach._id;
}