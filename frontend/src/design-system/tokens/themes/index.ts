/**
 * Theme registry — the single source of truth for Tera-Story themes.
 *
 * Each theme is defined in its own file (`mist.ts`, `dusk.ts`, `library.ts`,
 * `moon.ts`); `template.ts` is the starting point for a new one and `README.md`
 * documents the workflow. This module aggregates them and exposes the ids,
 * labels and dark-theme list the rest of the app imports.
 *
 * The old 5 themes (light/dark/cyberpunk/sepia/abyssal) are frozen at the
 * backend enum and only reachable through `utils/themeBridge.ts`.
 */

import type { ThemeTokens } from './types';
import { mist } from './mist';
import { dusk } from './dusk';
import { library } from './library';
import { moon } from './moon';

export type { ThemeTokens } from './types';

/** The theme IDs — also used as `data-theme` on <html>. */
export const THEME_IDS = ['mist', 'dusk', 'library', 'moon'] as const;

export type ThemeId = (typeof THEME_IDS)[number];

/** Cycle order for the theme toggle (same ids, explicit public alias). */
export const THEME_ORDER = THEME_IDS;

/** Default theme when nothing is persisted yet. */
export const DEFAULT_THEME: ThemeId = 'mist';

/** Themes that render on a dark background (drives `color-scheme`). */
export const DARK_THEMES: readonly ThemeId[] = ['dusk', 'moon'];

/** Theme display names (labels live in i18n, these are fallbacks). */
export const THEME_FALLBACK_LABELS: Record<ThemeId, string> = {
  mist: 'Sương sáng',
  dusk: 'Hoàng hôn',
  library: 'Thư viện',
  moon: 'Đêm trăng',
};

/** All theme token sets, keyed by id. */
export const THEME_TOKENS: Record<ThemeId, ThemeTokens> = {
  mist,
  dusk,
  library,
  moon,
};

/** Next theme in the fixed cycle order (wraps). */
export function nextTheme(current: ThemeId): ThemeId {
  const index = THEME_IDS.indexOf(current);
  return THEME_IDS[(index + 1) % THEME_IDS.length] ?? DEFAULT_THEME;
}

export function isThemeId(value: string): value is ThemeId {
  return (THEME_IDS as readonly string[]).includes(value);
}