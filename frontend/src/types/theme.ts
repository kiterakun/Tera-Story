/**
 * Theme model — v2.
 *
 * The UI ships 4 new themes (`mist`, `dusk`, `library`, `moon`). The
 * backend `UserSettings.theme` enum is FROZEN at the 5 old values
 * (light/dark/cyberpunk/sepia/abyssal) — this UI rebuild does not touch
 * it. `utils/themeBridge.ts` maps between the two.
 *
 * Local UI theme is the source of truth; the server value is a
 * preference to seed a fresh install (see also `stores/uiStore.ts`).
 */

/** The 4 new UI themes — mirrors `design-system/tokens/themes.ts`. */
export type AppTheme = 'mist' | 'dusk' | 'library' | 'moon';

/** Frozen server enum (do not add/remove values). */
export type ServerTheme = 'light' | 'dark' | 'cyberpunk' | 'sepia' | 'abyssal';

/** All themes in cycle order — used by theme pickers + toggle. */
export const APP_THEMES: readonly AppTheme[] = ['mist', 'dusk', 'library', 'moon'];

export const DEFAULT_APP_THEME: AppTheme = 'mist';

export function isAppTheme(value: unknown): value is AppTheme {
  return typeof value === 'string' && (APP_THEMES as readonly string[]).includes(value);
}

export function isServerTheme(value: unknown): value is ServerTheme {
  return (
    typeof value === 'string' &&
    ['light', 'dark', 'cyberpunk', 'sepia', 'abyssal'].includes(value)
  );
}