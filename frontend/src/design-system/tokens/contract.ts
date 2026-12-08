/**
 * Token contract — helpers shared by components + tests.
 *
 * Responsibilities:
 * - enumerate the full token surface so tests can assert parity across themes
 * - compute WCAG contrast ratios (evidence for the AA claim in DESIGN.md §8)
 * - resolve a token to a CSS `var(--...)` reference
 */

import { THEME_IDS, THEME_TOKENS, type ThemeId, type ThemeTokens } from './themes';

/** CSS variable name for a color token, e.g. `--accent`. */
export function cssVarName(token: keyof ThemeTokens): string {
  return `--${token}`;
}

/** Tailwind / CSS reference for a token, e.g. `var(--accent)`. */
export function tokenRef(token: keyof ThemeTokens): string {
  return `var(${cssVarName(token)})`;
}

/** All tokens a theme must define (used by the contract test). */
export const TOKEN_KEYS: readonly (keyof ThemeTokens)[] = [
  'bg',
  'surface',
  'surface-2',
  'ink',
  'ink-2',
  'line',
  'accent',
  'accent-ink',
  'accent-soft',
  'secondary',
  'success',
  'success-soft',
  'warning',
  'warning-soft',
  'danger',
  'danger-soft',
  'danger-ink',
  'info',
  'info-soft',
  'highlight',
  'highlight-soft',
  'muted',
  'muted-soft',
  'overlay',
  'arcane',
  'arcane-soft',
  'nature',
  'nature-soft',
  'ember',
  'ember-soft',
  'frost',
  'frost-soft',
  'rar-common',
  'rar-uncommon',
  'rar-rare',
  'rar-epic',
  'rar-legendary',
  'rar-common-soft',
  'rar-uncommon-soft',
  'rar-rare-soft',
  'rar-epic-soft',
  'rar-legendary-soft',
];

/** Parses `#rgb` / `#rrggbb` into 0-255 channels. Returns null if invalid. */
export function parseHex(hex: string): [number, number, number] | null {
  const value = hex.trim();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value);
  if (short) {
    return [
      parseInt(short[1]! + short[1]!, 16),
      parseInt(short[2]! + short[2]!, 16),
      parseInt(short[3]! + short[3]!, 16),
    ];
  }
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (long) {
    return [parseInt(long[1]!, 16), parseInt(long[2]!, 16), parseInt(long[3]!, 16)];
  }
  return null;
}

function channelToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Relative luminance (WCAG 2.1). */
export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) throw new Error(`Not a hex color: ${hex}`);
  const [r, g, b] = rgb;
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

/** WCAG contrast ratio between two colors (1 – 21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Contrast of foreground `ink` against the theme background. */
export function inkContrast(themeId: ThemeId): number {
  const tokens = THEME_TOKENS[themeId];
  return contrastRatio(tokens.ink, tokens.bg);
}

/** Contrast of secondary text `ink-2` against the theme background. */
export function ink2Contrast(themeId: ThemeId): number {
  const tokens = THEME_TOKENS[themeId];
  return contrastRatio(tokens['ink-2'], tokens.bg);
}

/** Contrast of `accent` against the theme background (non-text UI ≥ 3:1). */
export function accentContrast(themeId: ThemeId): number {
  const tokens = THEME_TOKENS[themeId];
  return contrastRatio(tokens.accent, tokens.bg);
}

/** Contrast of `accent-ink` placed on top of an `accent` surface. */
export function accentInkContrast(themeId: ThemeId): number {
  const tokens = THEME_TOKENS[themeId];
  return contrastRatio(tokens['accent-ink'], tokens.accent);
}

/** Themes ordered for pickers and theme-cycling helpers. */
export const THEME_ORDER: readonly ThemeId[] = THEME_IDS;

/** Next theme in the fixed order (wraps). */
export function nextTheme(current: ThemeId): ThemeId {
  const index = THEME_ORDER.indexOf(current);
  const next = THEME_ORDER[(index + 1) % THEME_ORDER.length];
  return next ?? THEME_ORDER[0]!;
}