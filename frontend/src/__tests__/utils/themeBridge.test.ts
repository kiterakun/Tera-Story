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
  it('maps the 5 new themes to the frozen server enum', () => {
    expect(THEME_TO_WIRE).toEqual({
      ink: 'light',
      voyage: 'sepia',
      ember: 'dark',
      sky: 'cyberpunk',
      astra: 'abyssal',
    });
  });

  it('covers every legacy enum value in the reverse direction', () => {
    expect(WIRE_TO_THEME).toEqual({
      light: 'ink',
      dark: 'ember',
      sepia: 'voyage',
      cyberpunk: 'sky',
      abyssal: 'astra',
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
    expect(toWireTheme('ink')).toBe('light');
    expect(toWireTheme('ember')).toBe('dark');
    expect(toWireTheme('sky')).toBe('cyberpunk');
    expect(toWireTheme('astra')).toBe('abyssal');
  });
});

describe('ThemeBridge — fromWireTheme', () => {
  it('converts each legacy value', () => {
    expect(fromWireTheme('light')).toBe('ink');
    expect(fromWireTheme('sepia')).toBe('voyage');
    expect(fromWireTheme('cyberpunk')).toBe('sky');
    expect(fromWireTheme('abyssal')).toBe('astra');
    expect(fromWireTheme('dark')).toBe('ember');
  });

  it('clamps unknown / invalid server values to the app default instead of throwing', () => {
    expect(fromWireTheme('neon')).toBe(FALLBACK_THEME);
    expect(fromWireTheme('')).toBe(FALLBACK_THEME);
    expect(fromWireTheme(null)).toBe(FALLBACK_THEME);
    expect(fromWireTheme(undefined)).toBe(FALLBACK_THEME);
    expect(fromWireTheme(42)).toBe(FALLBACK_THEME);
    expect(fromWireTheme({ theme: 'ink' })).toBe(FALLBACK_THEME);
  });

  it('accepts an already-valid UI id (idempotent)', () => {
    expect(fromWireTheme('sky')).toBe('sky');
    expect(fromWireTheme('ink')).toBe('ink');
  });

  it('exposes the two distinct fallbacks', () => {
    expect(FALLBACK_THEME).toBe('voyage');
    expect(DARK_FALLBACK_THEME).toBe('ember');
  });
});

describe('ThemeBridge — roundtrip + cycle', () => {
  it('roundtrips the 5 themes through the wire enum', () => {
    for (const theme of APP_THEMES) {
      expect(roundtripTheme(theme)).toBe(theme);
    }
  });

  it('is lossless for every server preference', () => {
    for (const wire of Object.keys(WIRE_TO_THEME)) {
      expect(toWireTheme(fromWireTheme(wire))).toBe(wire);
    }
  });

  it('cycles through all five palettes', () => {
    expect(nextTheme('voyage')).toBe('ink');
    expect(nextTheme('ink')).toBe('sky');
    expect(nextTheme('sky')).toBe('ember');
    expect(nextTheme('ember')).toBe('astra');
    expect(nextTheme('astra')).toBe('voyage');
  });
});

describe('Theme type guards', () => {
  it('recognises the 5 UI ids only', () => {
    const ui: AppTheme[] = ['voyage', 'ink', 'ember', 'sky', 'astra'];
    for (const t of ui) expect(isAppTheme(t)).toBe(true);
    expect(isAppTheme('light')).toBe(false);
    expect(isAppTheme('cyberpunk')).toBe(false);
    expect(isAppTheme('')).toBe(false);
    expect(isAppTheme(null)).toBe(false);
  });

  it('recognises the legacy enum only', () => {
    expect(isServerTheme('light')).toBe(true);
    expect(isServerTheme('abyssal')).toBe(true);
    expect(isServerTheme('ink')).toBe(false);
    expect(isServerTheme('nope')).toBe(false);
    expect(isServerTheme(undefined)).toBe(false);
  });

  it('defaults to voyage for a fresh install', () => {
    expect(DEFAULT_APP_THEME).toBe('voyage');
  });
});
