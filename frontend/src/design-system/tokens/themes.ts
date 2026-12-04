/**
 * Theme tokens — the single source of truth for the 4 new Tera-Story themes.
 *
 * Source: `Design/DESIGN.md` §1.2 + `Design/tokens.css` (preview shell).
 * These values are MIRRORED as CSS variables in `src/index.css`
 * (`[data-theme="..."]` blocks). The token-contract test
 * (`src/__tests__/design-system/tokens.test.ts` enforces that both sides
 * stay in sync, and that every theme defines every token.
 *
 * The old 5 themes (light/dark/cyberpunk/sepia/abyssal) are frozen at the
 * backend enum and only reachable through `utils/themeBridge.ts`.
 */

/** The 4 new theme IDs — also used as `data-theme` on <html>. */
export const THEME_IDS = ['mist', 'dusk', 'library', 'moon'] as const;

export type ThemeId = (typeof THEME_IDS)[number];

/** Cycle order for the theme toggle (same ids, explicit public alias). */
export const THEME_ORDER = THEME_IDS;

/** Next theme in the fixed cycle order (wraps). */
export function nextTheme(current: ThemeId): ThemeId {
  const index = THEME_IDS.indexOf(current);
  return THEME_IDS[(index + 1) % THEME_IDS.length] ?? DEFAULT_THEME;
}

/** Surface + semantic color tokens every theme must define. */
export interface ThemeTokens {
  bg: string;
  surface: string;
  'surface-2': string;
  ink: string;
  'ink-2': string;
  line: string;
  accent: string;
  'accent-ink': string;
  'accent-soft': string;
  secondary: string;
  success: string;
  'success-soft': string;
  warning: string;
  'warning-soft': string;
  danger: string;
  'danger-soft': string;
  info: string;
  'info-soft': string;
  highlight: string;
  'highlight-soft': string;
  muted: string;
  'muted-soft': string;
  overlay: string;
  'rar-common': string;
  'rar-uncommon': string;
  'rar-rare': string;
  'rar-epic': string;
  'rar-legendary': string;
  'rar-common-soft': string;
  'rar-uncommon-soft': string;
  'rar-rare-soft': string;
  'rar-epic-soft': string;
  'rar-legendary-soft': string;
}

/** Theme display names (labels live in i18n, these are fallbacks). */
export const THEME_FALLBACK_LABELS: Record<ThemeId, string> = {
  mist: 'Sương sáng',
  dusk: 'Hoàng hôn',
  library: 'Thư viện',
  moon: 'Đêm trăng',
};

export const THEME_TOKENS: Record<ThemeId, ThemeTokens> = {
  mist: {
    bg: '#F6F4EF',
    surface: '#FFFFFF',
    'surface-2': '#EFEDE6',
    ink: '#23282A',
    'ink-2': '#55605F',
    line: '#DEDCD3',
    accent: '#A8543C',
    'accent-ink': '#FFFFFF',
    'accent-soft': '#F4E6E0',
    secondary: '#4F6F62',
    success: '#3F7460',
    'success-soft': '#E8F0EC',
    warning: '#9A6A24',
    'warning-soft': '#F5EEDC',
    danger: '#A23E3E',
    'danger-soft': '#F5E5E5',
    info: '#4B6A7A',
    'info-soft': '#E5EDF1',
    highlight: '#8A5B86',
    'highlight-soft': '#F0E8F0',
    muted: '#8A8D8C',
    'muted-soft': '#F0EFEA',
    overlay: '#23282A',
    'rar-common': '#7A8180',
    'rar-uncommon': '#4F7A56',
    'rar-rare': '#3E6D91',
    'rar-epic': '#8A5B86',
    'rar-legendary': '#A4772E',
    'rar-common-soft': '#ECEEED',
    'rar-uncommon-soft': '#E5EDE6',
    'rar-rare-soft': '#E3EAF0',
    'rar-epic-soft': '#F0E8F0',
    'rar-legendary-soft': '#F5EEDC',
  },
  dusk: {
    bg: '#2B2422',
    surface: '#362D2B',
    'surface-2': '#423734',
    ink: '#F5EEE6',
    'ink-2': '#C7B7AC',
    line: '#554743',
    accent: '#E6A87C',
    'accent-ink': '#2B2422',
    'accent-soft': '#4A352C',
    secondary: '#A9BFAE',
    success: '#9FC0A8',
    'success-soft': '#2A3A2E',
    warning: '#E0BC7E',
    'warning-soft': '#3A3020',
    danger: '#E39A8B',
    'danger-soft': '#3A2520',
    info: '#A9C1D0',
    'info-soft': '#252F36',
    highlight: '#D3AEC7',
    'highlight-soft': '#352A35',
    muted: '#8A7E76',
    'muted-soft': '#2E2725',
    overlay: '#1A1514',
    'rar-common': '#B6AC9F',
    'rar-uncommon': '#9FC0A8',
    'rar-rare': '#A9C1D0',
    'rar-epic': '#D3AEC7',
    'rar-legendary': '#E8C483',
    'rar-common-soft': '#2E2A26',
    'rar-uncommon-soft': '#1E2A22',
    'rar-rare-soft': '#1E2830',
    'rar-epic-soft': '#2E2630',
    'rar-legendary-soft': '#2E2618',
  },
  library: {
    bg: '#EFE6D6',
    surface: '#F8F2E7',
    'surface-2': '#E5D9C5',
    ink: '#3A3229',
    'ink-2': '#6A5D4E',
    line: '#D5C6AE',
    accent: '#456770',
    'accent-ink': '#FFFFFF',
    'accent-soft': '#DCE7E7',
    secondary: '#8C5736',
    success: '#4F7259',
    'success-soft': '#E0E8E2',
    warning: '#8E6529',
    'warning-soft': '#F0E8D5',
    danger: '#9C4C42',
    'danger-soft': '#F0E2DF',
    info: '#456770',
    'info-soft': '#DCE6E9',
    highlight: '#785C80',
    'highlight-soft': '#E8DFEA',
    muted: '#817768',
    'muted-soft': '#E8E2D5',
    overlay: '#3A3229',
    'rar-common': '#817768',
    'rar-uncommon': '#4F7259',
    'rar-rare': '#456770',
    'rar-epic': '#785C80',
    'rar-legendary': '#9A752F',
    'rar-common-soft': '#E8E2D5',
    'rar-uncommon-soft': '#E0E8E2',
    'rar-rare-soft': '#DCE6E9',
    'rar-epic-soft': '#E8DFEA',
    'rar-legendary-soft': '#F0E8D5',
  },
  moon: {
    bg: '#121D20',
    surface: '#1A2A2D',
    'surface-2': '#223538',
    ink: '#E7F0EB',
    'ink-2': '#A9C0B8',
    line: '#335054',
    accent: '#9FCBB6',
    'accent-ink': '#10201F',
    'accent-soft': '#2A4644',
    secondary: '#D8BE86',
    success: '#9FCBB6',
    'success-soft': '#1E3A30',
    warning: '#D8BE86',
    'warning-soft': '#2E2A1A',
    danger: '#E1A199',
    'danger-soft': '#3A2220',
    info: '#A7C5D0',
    'info-soft': '#1E2E36',
    highlight: '#C6B4D8',
    'highlight-soft': '#2E2638',
    muted: '#5A6E6A',
    'muted-soft': '#182528',
    overlay: '#0A1214',
    'rar-common': '#A7B6B3',
    'rar-uncommon': '#9FCBB6',
    'rar-rare': '#A7C5D0',
    'rar-epic': '#C6B4D8',
    'rar-legendary': '#D8BE86',
    'rar-common-soft': '#1A2224',
    'rar-uncommon-soft': '#1E3A30',
    'rar-rare-soft': '#1E2E36',
    'rar-epic-soft': '#2E2638',
    'rar-legendary-soft': '#2E2A1A',
  },
};

/** Themes that render on a dark background (drives `color-scheme`). */
export const DARK_THEMES: readonly ThemeId[] = ['dusk', 'moon'];

/** Default theme when nothing is persisted yet. */
export const DEFAULT_THEME: ThemeId = 'mist';

export function isThemeId(value: string): value is ThemeId {
  return (THEME_IDS as readonly string[]).includes(value);
}