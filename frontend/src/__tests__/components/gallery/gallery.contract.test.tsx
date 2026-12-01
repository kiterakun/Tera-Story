import { describe, expect, it } from 'vitest';
import {
  resolveGalleryPhase,
  hasActiveFilter,
  filterByKeyword,
} from '../../../components/gallery/gallery.contract';

describe('gallery.contract', () => {
  describe('resolveGalleryPhase', () => {
    it('treats the first fetch as loading, never as "you have nothing"', () => {
      expect(resolveGalleryPhase(true, null, 0)).toBe('loading');
    });

    it('separates a real failure from an empty collection', () => {
      expect(resolveGalleryPhase(false, 'Failed to load gallery', 0)).toBe('error');
      expect(resolveGalleryPhase(false, null, 0)).toBe('empty');
    });

    it('reports ready only when cards actually arrived', () => {
      expect(resolveGalleryPhase(false, null, 3)).toBe('ready');
    });

    it('lets a real failure win over a non-empty list (stale cards during refetch)', () => {
      // refetch sets error while cards are still on screen — the grid must
      // stay visible rather than flipping to the error full-page state.
      expect(resolveGalleryPhase(false, 'boom', 2)).toBe('error');
    });
  });

  describe('hasActiveFilter', () => {
    it('is false with no filters', () => {
      expect(hasActiveFilter({})).toBe(false);
    });

    it('is false for a whitespace-only keyword', () => {
      expect(hasActiveFilter({ keyword: '   ' })).toBe(false);
    });

    it('is true for a keyword, rarity, or category', () => {
      expect(hasActiveFilter({ keyword: 'moon' })).toBe(true);
      expect(hasActiveFilter({ rarity: 'rare' })).toBe(true);
      expect(hasActiveFilter({ category: 'combat' })).toBe(true);
    });
  });

  describe('filterByKeyword', () => {
    const cards = [
      { title: 'Moonlit Crossing' },
      { title: 'Ba tiếng gõ' },
      { title: 'The Longest Night' },
    ];

    it('returns the same list when no keyword is set', () => {
      expect(filterByKeyword(cards, undefined)).toHaveLength(3);
      expect(filterByKeyword(cards, '   ')).toHaveLength(3);
    });

    it('matches case-insensitively on the title', () => {
      expect(filterByKeyword(cards, 'moonlit')).toEqual([{ title: 'Moonlit Crossing' }]);
      expect(filterByKeyword(cards, 'NIGHT')).toEqual([{ title: 'The Longest Night' }]);
    });

    it('handles the Vietnamese diacritics the API can return', () => {
      expect(filterByKeyword(cards, 'gõ')).toEqual([{ title: 'Ba tiếng gõ' }]);
    });

    it('returns an empty list when nothing matches', () => {
      expect(filterByKeyword(cards, 'zzz')).toEqual([]);
    });
  });
});