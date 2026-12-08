/**
 * Theme token contract — the shape every theme file must satisfy.
 *
 * A "theme" is a plain object of the 37 color tokens below. Each theme lives
 * in its own file in this directory (`mist.ts`, `dusk.ts`, …); `template.ts`
 * is the copy-paste starting point for a new theme and `index.ts` aggregates
 * them into the `THEME_TOKENS` record the rest of the app consumes.
 *
 * The values here are MIRRORED as CSS variables in `src/index.css`
 * (`[data-theme="..."]` blocks). The token-contract test
 * (`src/__tests__/design-system/tokens.test.ts`) enforces that both sides stay
 * in sync and that every theme defines every token.
 *
 * To add a new color to EVERY theme (a new "context" color):
 *   1. add the key here (and a `-soft` companion if it needs a fill),
 *   2. add it to `template.ts`,
 *   3. add a value to each theme file,
 *   4. add `--key: #HEX;` to each `[data-theme]` block in `index.css`,
 *   5. extend `TOKEN_KEYS` in `contract.ts` and the `colors` map in
 *      `tailwind.config.ts` if it should be a Tailwind utility.
 */

/** Surface + semantic color tokens every theme must define (38 total). */
export interface ThemeTokens {
  /* Surfaces */
  bg: string;
  surface: string;
  'surface-2': string;
  /* Text */
  ink: string;
  'ink-2': string;
  line: string;
  /* Accent */
  accent: string;
  'accent-ink': string;
  'accent-soft': string;
  secondary: string;
  /* Semantic status (+ soft fills) */
  success: string;
  'success-soft': string;
  warning: string;
  'warning-soft': string;
  danger: string;
  'danger-soft': string;
  /** Foreground ON solid danger surfaces (delete/destructive buttons) — tuned per theme for ≥4.5:1 on `danger`. */
  'danger-ink': string;
  info: string;
  'info-soft': string;
  /* Highlight (romance / mentor / epic) + muted + overlay */
  highlight: string;
  'highlight-soft': string;
  muted: string;
  'muted-soft': string;
  overlay: string;
  /* Context colors — extra hues so UI can match many narrative contexts
     (arcane magic, untamed nature, warm ember/fire, cold frost/ice). */
  arcane: string;
  'arcane-soft': string;
  nature: string;
  'nature-soft': string;
  ember: string;
  'ember-soft': string;
  frost: string;
  'frost-soft': string;
  /* Rarity — 5 levels, border + soft fill (no glow) */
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