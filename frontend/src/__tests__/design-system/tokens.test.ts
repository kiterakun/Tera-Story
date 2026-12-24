/**
 * Token contract test — enforces the DESIGN.md §1.2 token rules:
 *
 * 1. Every theme defines every color token (no gaps → no invisible text).
 * 2. The CSS variables in `src/index.css` mirror `design-system/tokens/themes.ts`.
 * 3. WCAG AA contrast for the text pairs (ink/ink-2 vs bg) and for
 *    accent-on-accent (buttons) — evidence for DESIGN.md §8 criterion.
 * 4. The legacy aliases are derived, not independent, per theme.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  THEME_IDS,
  THEME_TOKENS,
  THEME_FALLBACK_LABELS,
  DARK_THEMES,
  DEFAULT_THEME,
  isThemeId,
} from '../../design-system/tokens/themes';
import {
  parseHex,
  relativeLuminance,
  tokenRef,
  cssVarName,
  TOKEN_KEYS,
  contrastRatio,
  inkContrast,
  ink2Contrast,
  accentContrast,
  accentInkContrast,
  nextTheme,
} from '../../design-system/tokens/contract';

const CSS = ['index.css', 'design-system/tokens/themes.css'].map(path =>
  readFileSync(resolve(__dirname, '../../../src', path), 'utf-8').replaceAll('\r\n', '\n')
).join('\n');

/** Extracts the `[data-theme="x"] { … }` block for a theme from index.css. */
function themeBlock(theme: string): string {
  const escaped = theme.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\[data-theme="${escaped}"\\]\\s*\\{([\\s\\S]*?)\\n\\}`);
  const match = CSS.match(re);
  expect(match, `missing [data-theme="${theme}"] block`).not.toBeNull();
  return match![1]!;
}

describe('Theme ids', () => {
  it('exposes exactly the 5 approved themes', () => {
    expect([...THEME_IDS]).toEqual(['voyage', 'ink', 'sky', 'ember', 'astra']);
  });

  it('has a display label for each theme', () => {
    for (const id of THEME_IDS) {
      expect(THEME_FALLBACK_LABELS[id]).toBeTruthy();
    }
  });

  it('marks the two dark themes', () => {
    expect([...DARK_THEMES]).toEqual(['ember', 'astra']);
  });

  it('defaults to voyage', () => {
    expect(DEFAULT_THEME).toBe('voyage');
  });

  it('validates theme ids', () => {
    expect(isThemeId('voyage')).toBe(true);
    expect(isThemeId('astra')).toBe(true);
    expect(isThemeId('cyberpunk')).toBe(false);
    expect(isThemeId('')).toBe(false);
  });
});

describe('Token parity across themes', () => {
  it('defines every token for every theme', () => {
    for (const id of THEME_IDS) {
      const tokens = THEME_TOKENS[id];
      for (const key of TOKEN_KEYS) {
        expect(tokens[key], `${id}.${key}`).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });

  it('has no extra keys beyond the contract', () => {
    for (const id of THEME_IDS) {
      const keys = Object.keys(THEME_TOKENS[id]).sort();
      expect(keys, `${id} keys`).toEqual([...TOKEN_KEYS].sort());
    }
  });

  it('mirrors every token as a CSS variable in the generated stylesheet', () => {
    for (const id of THEME_IDS) {
      const block = themeBlock(id);
      const tokens = THEME_TOKENS[id];
      for (const key of TOKEN_KEYS) {
        const value = tokens[key].toUpperCase();
        expect(block, `${id} --${key}`).toMatch(
          new RegExp(`--${key.replace('-', '\\-')}:\\s*${value}`),
        );
      }
    }
  });

  it('drops the old .theme-* selector blocks (comments may still mention them)', () => {
    const stripped = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const legacy of ['theme-light', 'theme-dark', 'theme-cyberpunk', 'theme-sepia', 'theme-abyssal']) {
      expect(stripped).not.toContain(legacy);
    }
  });

  it('derives legacy aliases from the new tokens', () => {
    const block = CSS.match(/\[data-theme\]\s*\{([\s\S]*?)\n\}/);
    expect(block).not.toBeNull();
    const body = block![1];
    expect(body).toMatch(/--ink-950:\s*var\(--bg\)/);
    expect(body).toMatch(/--ink-800:\s*var\(--surface\)/);
    expect(body).toMatch(/--accent-500:\s*var\(--accent\)/);
    expect(body).toMatch(/--rarity-rare:\s*var\(--rar-rare\)/);
    expect(body).toMatch(/--shadow-glow:\s*var\(--shadow-1\)/);
  });
});

describe('Color math helpers', () => {
  it('parses 3- and 6-digit hex', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    expect(parseHex('#F6F4EF')).toEqual([246, 244, 239]);
    expect(parseHex('nope')).toBeNull();
  });

  it('computes known luminance anchors', () => {
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#000000')).toBeCloseTo(0, 5);
  });

  it('computes contrast for known pairs', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('builds css var references', () => {
    expect(cssVarName('surface-2')).toBe('--surface-2');
    expect(tokenRef('accent')).toBe('var(--accent)');
  });
});

describe('WCAG AA contrast evidence (DESIGN.md §8)', () => {
  // AA: >= 4.5:1 for body text, >= 3:1 for large text / non-text UI.
  it('ink on bg passes AA in every theme', () => {
    for (const id of THEME_IDS) {
      expect(inkContrast(id), `${id} ink/bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('secondary ink on bg passes AA in every theme', () => {
    for (const id of THEME_IDS) {
      expect(ink2Contrast(id), `${id} ink-2/bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('accent on bg passes non-text AA in every theme', () => {
    for (const id of THEME_IDS) {
      expect(accentContrast(id), `${id} accent/bg`).toBeGreaterThanOrEqual(3);
    }
  });

  it('accent-ink on accent passes AA in every theme (buttons)', () => {
    for (const id of THEME_IDS) {
      expect(accentInkContrast(id), `${id} accent-ink/accent`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('records the measured ratios for the design record', () => {
    const record = THEME_IDS.map(id => ({
      theme: id,
      ink: Number(inkContrast(id).toFixed(2)),
      ink2: Number(ink2Contrast(id).toFixed(2)),
      accent: Number(accentContrast(id).toFixed(2)),
    }));
    // Kept as data — if this fails, a token regressed; re-check DESIGN.md §1.2.
    expect(record.every(r => r.ink >= 4.5 && r.ink2 >= 4.5)).toBe(true);
  });
});

describe('Theme cycling', () => {
  it('cycles through the fixed order and wraps', () => {
    expect(nextTheme('voyage')).toBe('ink');
    expect(nextTheme('ink')).toBe('sky');
    expect(nextTheme('sky')).toBe('ember');
    expect(nextTheme('ember')).toBe('astra');
    expect(nextTheme('astra')).toBe('voyage');
  });
});
describe('On-color and soft surface contrast', () => {
  for (const id of THEME_IDS) {
    it('maintains legibility for ' + id, () => {
      const colors = THEME_TOKENS[id];
      for (const key of TOKEN_KEYS) {
        if (!key.endsWith('-soft')) continue;
        const text = TOKEN_KEYS.find(candidate => candidate + '-soft' === key);
        expect(text).toBeDefined();
        expect(contrastRatio(colors[text!], colors[key]), key).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(colors['danger-ink'], colors.danger)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors['accent-ink'], colors['accent-hover'])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.control, colors.surface)).toBeGreaterThanOrEqual(3);
    });
  }
});
