/**
 * Theme bridge — maps the 4 new UI themes to the frozen backend enum
 * and back.
 *
 * Rules (IMPLEMENTATION_PLAN.md §1.4):
 * - mist    → light
 * - dusk    → sepia
 * - library → cyberpunk
 * - moon    → abyssal
 * - any unknown/invalid server value → falls back to `moon` (the dark
 *   theme that stays readable) rather than throwing.
 *
 * The payload sent to the server is ALWAYS one of the 5 legacy values.
 * The local UI never sends a new theme id to the backend.
 */

import {
  APP_THEMES,
  DEFAULT_APP_THEME,
  isAppTheme,
  isServerTheme,
  type AppTheme,
  type ServerTheme,
} from '../types/theme';

/** UI theme → legacy server value (the only keys we ever send up). */
export const THEME_TO_WIRE: Record<AppTheme, ServerTheme> = {
  mist: 'light',
  dusk: 'sepia',
  library: 'cyberpunk',
  moon: 'abyssal',
};

/** Legacy server value → UI theme (clamps unknown values). */
export const WIRE_TO_THEME: Record<ServerTheme, AppTheme> = {
  light: 'mist',
  dark: 'moon',
  sepia: 'dusk',
  cyberpunk: 'library',
  abyssal: 'moon',
};

/**
 * Value used when a local theme string can't be recognised. The app's
 * default theme, not a dark one: a corrupt settings document should not
 * surprise the user with a dark screen.
 */
export const FALLBACK_THEME: AppTheme = DEFAULT_APP_THEME;

/** Legacy `dark` and `abyssal` both land here — the new palette has one cool-dark theme. */
export const DARK_FALLBACK_THEME: AppTheme = 'moon';

/** Converts a local UI theme to the legacy server enum value. */
export function toWireTheme(theme: AppTheme): ServerTheme {
  return THEME_TO_WIRE[theme] ?? THEME_TO_WIRE[FALLBACK_THEME];
}

/**
 * Converts a legacy server enum value to a local UI theme.
 *
 * Unknown / invalid values clamp to the app default (`mist`) so a corrupt
 * settings document can never produce an unstyled app (RISK_REGISTER: the
 * server does not validate this field). Only the two legacy DARK ids
 * (`dark`, `abyssal`) intentionally land on `moon`.
 */
export function fromWireTheme(serverTheme: unknown): AppTheme {
  if (isAppTheme(serverTheme)) return serverTheme;
  if (isServerTheme(serverTheme)) return WIRE_TO_THEME[serverTheme] ?? FALLBACK_THEME;
  if (typeof serverTheme === 'string') {
    // Tolerate a UI id stored by a newer/older client.
    const normalized = serverTheme.trim().toLowerCase();
    if (isAppTheme(normalized)) return normalized;
  }
  return FALLBACK_THEME;
}

/** Roundtrip sanity helper — used by tests + settings hydration. */
export function roundtripTheme(theme: AppTheme): AppTheme {
  return fromWireTheme(toWireTheme(theme));
}

/** Next theme in the fixed cycle order (wraps). */
export function nextTheme(current: AppTheme): AppTheme {
  const index = APP_THEMES.indexOf(current);
  if (index === -1) return FALLBACK_THEME;
  return APP_THEMES[(index + 1) % APP_THEMES.length] ?? FALLBACK_THEME;
}