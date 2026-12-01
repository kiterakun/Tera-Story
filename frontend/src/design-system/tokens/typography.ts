/**
 * Typography tokens — DESIGN.md §1.3.
 *
 * Faces are self-hosted via @fontsource (see `src/index.css` imports).
 * The CSS variables are the runtime source of truth; these constants
 * mirror them for components that need the family name at render time
 * (e.g. canvas or inline SVG text).
 */

/** Font roles used by the CSS variables `--font-*`. */
export const FONT_DISPLAY = "'Fraunces', Georgia, 'Times New Roman', serif";
export const FONT_READ = "'Newsreader', Georgia, serif";
export const FONT_UI = "'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Type scale in px — 12/13/14/16/18/20/24/30/38/48. */
export const FONT_SIZE = {
  xs: 12,
  sm: 13,
  md: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 38,
  '5xl': 48,
} as const;

export type FontSizeToken = keyof typeof FONT_SIZE;

/** Reading measure — prose never exceeds 68ch (DESIGN.md §1.5). */
export const READING_MAX_CH = 68;

/** UI measure for text-heavy forms. */
export const UI_MAX_CH = 72;

/** Line heights per role. */
export const LINE_HEIGHT = {
  display: 1.15,
  ui: 1.55,
  read: 1.75,
} as const;