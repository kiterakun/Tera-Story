/**
 * Theme bridge contract — guards the frozen backend enum mapping.
 *
 * Rules (IMPLEMENTATION_PLAN.md §1.4):
 *   mist → light · dusk → sepia · library → cyberpunk · moon → abyssal
 *
 * Two different fallbacks, on purpose:
 * - a legacy DARK id (`dark`, `abyssal`) → `moon`, the only cool-dark
 *   theme, so reading stays comfortable;
 * - anything the UI can't recognise at all → the app default `mist`,
 *   so a corrupt value never produces a dark screen out of nowhere.
 *
 * The payload we send is always one of the 5 legacy values.
 */

import { describe, expect, it } from 'vitest';
import {
  THEME_TO_WIRE,
  WIRE_TO_THEME,
  FALLBACK_THEME,
  DARK_FALLBACK_THEME,
  toWireTheme,
  fromWireTheme,
  roundtripTheme,
  nextTheme,
} from '../../utils/themeBridge';
import { APP_THEMES, DEFAULT_APP_THEME, isAppTheme, isServerTheme } from '../../types/theme';
import type { AppTheme, ServerTheme } from '../../types/theme';

describe('ThemeBridge — mapping tables', () => {
  it('maps the 4 new themes to the frozen legacy enum (IMPLEMENTATION_PLAN §1.4)', () => {
    expect(THEME_TO_WIRE).toEqual({
      mist: 'light',
      dusk: 'sepia',
      library: 'cyberpunk',
      moon: 'abyssal',
    });
  });

  it('covers every legacy enum value in the reverse direction', () => {
    expect(WIRE_TO_THEME).toEqual({
      light: 'mist',
      dark: 'moon',
      sepia: 'dusk',
      cyberpunk: 'library',
      abyssal: 'moon',
    });
  });

  it('never emits a value outside the backend enum', () => {
    const allowed: ServerTheme[] = ['light', 'dark', 'cyberpunk', 'sepia', 'abyssal'];
    for (const theme of APP_THEMES) {
      expect(allowed).toContain(toWireTheme(theme));
    }
  });
});

describe('ThemeBridge — toWireTheme', () => {
  it('converts each UI theme', () => {
    expect(toWireTheme('mist')).toBe('light');
    expect(toWireTheme('dusk')).toBe('sepia');
    expect(toWireTheme('library')).toBe('cyberpunk');
    expect(toWireTheme('moon')).toBe('abyssal');
  });
});

describe('ThemeBridge — fromWireTheme', () => {
  it('converts each legacy value', () => {
    expect(fromWireTheme('light')).toBe('mist');
    expect(fromWireTheme('sepia')).toBe('dusk');
    expect(fromWireTheme('cyberpunk')).toBe('library');
    expect(fromWireTheme('abyssal')).toBe('moon');
    expect(fromWireTheme('dark')).toBe('moon');
  });

  it('clamps unknown / invalid server values to the app default instead of throwing', () => {
    expect(fromWireTheme('neon')).toBe(FALLBACK_THEME);
    expect(fromWireTheme('')).toBe(FALLBACK_THEME);
    expect(fromWireTheme(null)).toBe(FALLBACK_THEME);
    expect(fromWireTheme(undefined)).toBe(FALLBACK_THEME);
    expect(fromWireTheme(42)).toBe(FALLBACK_THEME);
    expect(fromWireTheme({ theme: 'mist' })).toBe(FALLBACK_THEME);
  });

  it('accepts an already-valid UI id (idempotent)', () => {
    expect(fromWireTheme('library')).toBe('library');
    expect(fromWireTheme('mist')).toBe('mist');
  });

  it('exposes the two distinct fallbacks', () => {
    expect(FALLBACK_THEME).toBe('mist');
    expect(DARK_FALLBACK_THEME).toBe('moon');
  });
});

describe('ThemeBridge — roundtrip + cycle', () => {
  it('roundtrips the 4 themes through the wire enum', () => {
    for (const theme of APP_THEMES) {
      expect(roundtripTheme(theme)).toBe(theme);
    }
  });

  it('is lossless for the 4 UI themes, but many-to-one for legacy dark values', () => {
    // 4 UI themes roundtrip exactly…
    for (const theme of APP_THEMES) {
      expect(roundtripTheme(theme)).toBe(theme);
    }
    // …while `dark` and `abyssal` both collapse to `moon` because the new
    // palette has only one cool-dark theme. That is intentional: we never
    // send a value outside the frozen enum, and the reverse direction is
    // always a valid UI theme.
    expect(toWireTheme(fromWireTheme('light'))).toBe('light');
    expect(toWireTheme(fromWireTheme('sepia'))).toBe('sepia');
    expect(toWireTheme(fromWireTheme('cyberpunk'))).toBe('cyberpunk');
    expect(toWireTheme(fromWireTheme('abyssal'))).toBe('abyssal');
    // `dark` is the only legacy value that does not come back unchanged.
    expect(fromWireTheme('dark')).toBe('moon');
    expect(toWireTheme(fromWireTheme('dark'))).toBe('abyssal');
  });

  it('cycles mist → dusk → library → moon → mist', () => {
    expect(nextTheme('mist')).toBe('dusk');
    expect(nextTheme('dusk')).toBe('library');
    expect(nextTheme('library')).toBe('moon');
    expect(nextTheme('moon')).toBe('mist');
  });
});

describe('Theme type guards', () => {
  it('recognises the 4 UI ids only', () => {
    const ui: AppTheme[] = ['mist', 'dusk', 'library', 'moon'];
    for (const t of ui) expect(isAppTheme(t)).toBe(true);
    expect(isAppTheme('light')).toBe(false);
    expect(isAppTheme('cyberpunk')).toBe(false);
    expect(isAppTheme('')).toBe(false);
    expect(isAppTheme(null)).toBe(false);
  });

  it('recognises the legacy enum only', () => {
    expect(isServerTheme('light')).toBe(true);
    expect(isServerTheme('abyssal')).toBe(true);
    expect(isServerTheme('mist')).toBe(false);
    expect(isServerTheme('nope')).toBe(false);
    expect(isServerTheme(undefined)).toBe(false);
  });

  it('defaults to mist for a fresh install', () => {
    expect(DEFAULT_APP_THEME).toBe('mist');
  });
});