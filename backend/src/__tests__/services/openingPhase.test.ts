import { describe, it, expect } from 'vitest';
import {
  getOpeningPhase,
  buildOpeningWriterInstruction,
  buildOpeningContextInstruction,
} from '../../services/story/openingPhase';

describe('openingPhase', () => {
  describe('getOpeningPhase', () => {
    it('applies only to the very first chapter', () => {
      expect(getOpeningPhase(0)).toBe('opening');
    });

    it('returns null from chapter 2 onward (normal continuity flow)', () => {
      expect(getOpeningPhase(1)).toBeNull();
      expect(getOpeningPhase(2)).toBeNull();
      expect(getOpeningPhase(3)).toBeNull();
      expect(getOpeningPhase(10)).toBeNull();
    });
  });

  describe('buildOpeningWriterInstruction', () => {
    it('introduces BOTH world and protagonist together in chapter 1', () => {
      const text = buildOpeningWriterInstruction('opening', 0);
      expect(text).toContain('INTRODUCE THE WORLD AND THE PROTAGONIST');
      expect(text).toContain('CHAPTER 1');
      // World facet and protagonist facet are both mandatory in the one moment.
      expect(text.toLowerCase()).toContain('where and when');
      expect(text.toLowerCase()).toContain('desires, fears, and values');
      expect(text).toContain('Do NOT open with dialogue, a fight, a chase');
    });

    it('returns an empty string when there is no opening phase', () => {
      expect(buildOpeningWriterInstruction(null, 1)).toBe('');
      expect(buildOpeningWriterInstruction(null, 5)).toBe('');
    });
  });

  describe('buildOpeningContextInstruction', () => {
    it('plans the combined world+protagonist introduction for chapter 1', () => {
      const text = buildOpeningContextInstruction('opening', 0);
      expect(text).toContain('FIRST CHAPTER');
      expect(text).toContain('CHAPTER 1');
      expect(text.toLowerCase()).toContain('both the world and the protagonist');
    });

    it('returns an empty string when there is no opening phase', () => {
      expect(buildOpeningContextInstruction(null, 1)).toBe('');
      expect(buildOpeningContextInstruction(null, 6)).toBe('');
    });
  });
});
