import { describe, it, expect } from 'vitest';
import {
  getOpeningPhase,
  buildOpeningWriterInstruction,
  buildOpeningContextInstruction,
} from '../../services/story/openingPhase';

describe('openingPhase', () => {
  describe('getOpeningPhase', () => {
    it('gives each opening chapter a DISTINCT phase (no two consecutive chapters match)', () => {
      expect(getOpeningPhase(0)).toBe('world');
      expect(getOpeningPhase(1)).toBe('protagonist');
      expect(getOpeningPhase(2)).toBe('inciting');
      expect(getOpeningPhase(3)).toBe('rising');
    });

    it('returns null from chapter 5 onward (normal flow)', () => {
      expect(getOpeningPhase(4)).toBeNull();
      expect(getOpeningPhase(10)).toBeNull();
    });
  });

  describe('buildOpeningWriterInstruction', () => {
    it('produces world guidance for chapter 1', () => {
      const text = buildOpeningWriterInstruction('world', 0);
      expect(text).toContain('ESTABLISH THE WORLD');
      expect(text).toContain('CHAPTER 1');
    });

    it('produces protagonist guidance for chapter 2 and warns against repeating chapter 1', () => {
      const text = buildOpeningWriterInstruction('protagonist', 1);
      expect(text).toContain('ESTABLISH THE PROTAGONIST');
      expect(text).toContain('CHAPTER 2');
      expect(text.toLowerCase()).toContain('do not repeat');
    });

    it('produces inciting-incident guidance for chapter 3', () => {
      const text = buildOpeningWriterInstruction('inciting', 2);
      expect(text).toContain('INCITING INCIDENT');
      expect(text).toContain('CHAPTER 3');
    });

    it('produces rising-action guidance for chapter 4', () => {
      const text = buildOpeningWriterInstruction('rising', 3);
      expect(text).toContain('FIRST RISING ACTION');
      expect(text).toContain('CHAPTER 4');
    });

    it('returns an empty string when there is no opening phase', () => {
      expect(buildOpeningWriterInstruction(null, 5)).toBe('');
    });
  });

  describe('buildOpeningContextInstruction', () => {
    it('produces outline guidance for the world phase', () => {
      const text = buildOpeningContextInstruction('world', 0);
      expect(text).toContain('OUTLINE FOR WORLD INTRODUCTION');
      expect(text).toContain('CHAPTER 1');
    });

    it('produces outline guidance for the protagonist phase', () => {
      const text = buildOpeningContextInstruction('protagonist', 1);
      expect(text).toContain('OUTLINE FOR PROTAGONIST INTRODUCTION');
      expect(text).toContain('CHAPTER 2');
    });

    it('produces outline guidance for the inciting phase', () => {
      const text = buildOpeningContextInstruction('inciting', 2);
      expect(text).toContain('OUTLINE FOR THE INCITING INCIDENT');
    });

    it('produces outline guidance for the rising phase', () => {
      const text = buildOpeningContextInstruction('rising', 3);
      expect(text).toContain('OUTLINE FOR FIRST RISING ACTION');
    });

    it('returns an empty string when there is no opening phase', () => {
      expect(buildOpeningContextInstruction(null, 6)).toBe('');
    });
  });
});