import { describe, it, expect } from 'vitest';
import {
  getOpeningPhase,
  buildOpeningWriterInstruction,
  buildOpeningContextInstruction,
} from '../../services/story/openingPhase';

describe('openingPhase', () => {
  describe('getOpeningPhase', () => {
    it('treats the first two chapters as world introduction', () => {
      expect(getOpeningPhase(0)).toBe('world');
      expect(getOpeningPhase(1)).toBe('world');
    });

    it('treats chapters 3-4 as character introduction', () => {
      expect(getOpeningPhase(2)).toBe('character');
      expect(getOpeningPhase(3)).toBe('character');
    });

    it('returns null from chapter 5 onward (normal flow)', () => {
      expect(getOpeningPhase(4)).toBeNull();
      expect(getOpeningPhase(10)).toBeNull();
    });
  });

  describe('buildOpeningWriterInstruction', () => {
    it('produces world guidance for the world phase', () => {
      const text = buildOpeningWriterInstruction('world', 0);
      expect(text).toContain('ESTABLISH THE WORLD');
      expect(text).toContain('CHAPTER 1');
    });

    it('produces character guidance for the character phase', () => {
      const text = buildOpeningWriterInstruction('character', 2);
      expect(text).toContain('INTRODUCE THE MAIN CHARACTER');
      expect(text).toContain('CHAPTER 3');
    });

    it('returns an empty string when there is no opening phase', () => {
      expect(buildOpeningWriterInstruction(null, 5)).toBe('');
    });
  });

  describe('buildOpeningContextInstruction', () => {
    it('produces outline guidance for the world phase', () => {
      const text = buildOpeningContextInstruction('world', 1);
      expect(text).toContain('OUTLINE FOR WORLD INTRODUCTION');
      expect(text).toContain('CHAPTER 2');
    });

    it('produces outline guidance for the character phase', () => {
      const text = buildOpeningContextInstruction('character', 3);
      expect(text).toContain('OUTLINE FOR CHARACTER INTRODUCTION');
    });

    it('returns an empty string when there is no opening phase', () => {
      expect(buildOpeningContextInstruction(null, 6)).toBe('');
    });
  });
});