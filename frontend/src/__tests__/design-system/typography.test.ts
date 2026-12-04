import { describe, it, expect } from 'vitest';
import {
  READING_FONTS,
  DEFAULT_READING_FONT,
  FONT_READ,
  getReadingStack,
  isReadingFontId,
  type ReadingFontId,
} from '../../design-system/tokens/typography';

describe('reading font catalog', () => {
  it('ships at least the default face plus alternatives', () => {
    expect(READING_FONTS.length).toBeGreaterThanOrEqual(2);
    expect(READING_FONTS.some((f) => f.id === DEFAULT_READING_FONT)).toBe(true);
  });

  it('has unique ids and non-empty stacks', () => {
    const ids = READING_FONTS.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const font of READING_FONTS) {
      expect(font.stack.trim().length).toBeGreaterThan(0);
    }
  });

  it('every stack renders Vietnamese (serif/sans fallback present)', () => {
    for (const font of READING_FONTS) {
      // Each option must end in a generic family so Vietnamese glyphs resolve
      // even if the named face is unavailable.
      expect(/serif|sans-serif/.test(font.stack)).toBe(true);
    }
  });

  it('isReadingFontId narrows valid ids only', () => {
    expect(isReadingFontId('newsreader')).toBe(true);
    expect(isReadingFontId('lora')).toBe(true);
    expect(isReadingFontId('nope')).toBe(false);
    expect(isReadingFontId(undefined)).toBe(false);
  });

  it('getReadingStack resolves known ids and falls back to the default', () => {
    expect(getReadingStack('lora')).toContain('Lora');
    expect(getReadingStack('garbage')).toBe(FONT_READ);
    expect(getReadingStack(undefined)).toBe(FONT_READ);
  });

  it('default reading font id is a member of the catalog', () => {
    const ids = READING_FONTS.map((f) => f.id as ReadingFontId);
    expect(ids).toContain(DEFAULT_READING_FONT);
  });
});