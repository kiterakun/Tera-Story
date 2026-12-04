import { describe, expect, it } from 'vitest';
import {
  resolveAchievementPhase,
  resolveLockState,
  resolveProgressPercent,
  resolveLocalizedText,
  isCategoryActive,
  achievementId,
  countByStatus,
  latestUnlockAt,
  ACHIEVEMENT_CATEGORIES,
} from '../../../components/progression/achievements.contract';
import type { AchievementWithProgress } from '../../../services/achievementApi';

function ach(overrides: Partial<AchievementWithProgress> = {}): AchievementWithProgress {
  return {
    _id: 'a1',
    key: 'first_chapter',
    name: { en: 'First Chapter', vi: 'Chương đầu tiên' },
    description: { en: 'Write a chapter.', vi: 'Viết một chương.' },
    icon: 'star',
    category: 'milestone',
    rarity: 'common',
    hidden: false,
    unlockCriteria: { type: 'count', field: 'chapters', threshold: 10 },
    xpReward: 50,
    sortOrder: 1,
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    ...overrides,
  };
}

describe('achievements.contract', () => {
  describe('resolveAchievementPhase', () => {
    it('shows loading, never "you have none", on the first fetch', () => {
      expect(resolveAchievementPhase(true, null, 0)).toBe('loading');
    });

    it('separates a failed fetch from an empty collection', () => {
      expect(resolveAchievementPhase(false, 'Failed to load achievements', 0)).toBe('error');
      expect(resolveAchievementPhase(false, null, 0)).toBe('empty');
      expect(resolveAchievementPhase(false, null, 3)).toBe('ready');
    });
  });

  describe('resolveLockState', () => {
    it('unlocked wins, then hidden (never leak a hidden name)', () => {
      expect(resolveLockState({ unlocked: true, hidden: true, progress: 0 })).toBe('unlocked');
      expect(resolveLockState({ unlocked: false, hidden: true, progress: 0 })).toBe('hidden');
    });

    it('distinguishes in-progress from locked', () => {
      expect(resolveLockState({ unlocked: false, hidden: false, progress: 4 })).toBe('in-progress');
      expect(resolveLockState({ unlocked: false, hidden: false, progress: 0 })).toBe('locked');
    });
  });

  describe('resolveProgressPercent', () => {
    it('never divides by zero into NaN', () => {
      expect(resolveProgressPercent(0, undefined)).toBe(100);
      expect(resolveProgressPercent(0, 0)).toBe(100);
      expect(resolveProgressPercent(5, 10)).toBe(50);
    });

    it('clamps outside the range', () => {
      expect(resolveProgressPercent(25, 10)).toBe(100);
      expect(resolveProgressPercent(-5, 10)).toBe(0);
    });
  });

  describe('resolveLocalizedText', () => {
    const name = { en: 'First Chapter', vi: 'Chương đầu tiên' };
    it('picks the active language', () => {
      expect(resolveLocalizedText(name, 'vi')).toBe('Chương đầu tiên');
      expect(resolveLocalizedText(name, 'en')).toBe('First Chapter');
    });
    it('falls back to English when the language field is empty', () => {
      expect(resolveLocalizedText({ en: 'First Chapter', vi: '' }, 'vi')).toBe('First Chapter');
    });
    it('returns the fallback when the object is missing', () => {
      expect(resolveLocalizedText(undefined, 'vi', '—')).toBe('—');
    });
  });

  describe('isCategoryActive', () => {
    it('serves "all" as "no filter" and everything else as an exact tab', () => {
      expect(isCategoryActive(undefined, 'all')).toBe(true);
      expect(isCategoryActive('all', 'all')).toBe(false);
      expect(isCategoryActive('combat', 'combat')).toBe(true);
      expect(isCategoryActive('combat', 'exploration')).toBe(false);
    });
  });

  describe('counts', () => {
    const list = [
      ach({ _id: 'a', key: 'a', unlocked: true, unlockedAt: '2026-05-01T00:00:00.000Z', progress: 1 }),
      ach({ _id: 'b', key: 'b', progress: 4 }),
      ach({ _id: 'c', key: 'c', progress: 0 }),
      ach({ _id: 'd', key: 'd', unlocked: true, unlockedAt: '2026-05-09T00:00:00.000Z', progress: 10 }),
    ];

    it('counts by lock state', () => {
      expect(countByStatus(list)).toEqual({ unlocked: 2, inProgress: 1, locked: 1 });
    });

    it('finds the newest unlock, ignoring nulls', () => {
      expect(latestUnlockAt(list)).toBe('2026-05-09T00:00:00.000Z');
      expect(latestUnlockAt([ach({ unlocked: false })])).toBeNull();
    });
  });

  describe('achievementId', () => {
    it('prefers the backend key, which is what the detail route uses', () => {
      expect(achievementId({ _id: 'x', key: 'first_chapter' })).toBe('first_chapter');
      expect(achievementId({ _id: 'x', key: '' })).toBe('x');
    });
  });

  describe('ACHIEVEMENT_CATEGORIES', () => {
    it('matches the categories the seed actually produces', () => {
      // Backend seeds: exploration, milestone, combat, collection, hidden.
      // "social" appears in the i18n map but has no seeded achievement, so a
      // tab for it would always be empty.
      expect([...ACHIEVEMENT_CATEGORIES]).toEqual(['exploration', 'combat', 'collection', 'milestone', 'hidden']);
    });
  });
});