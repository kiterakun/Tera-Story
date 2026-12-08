/**
 * THEME TEMPLATE — copy this file to add a new theme.
 *
 * Steps to add a theme (e.g. "emberfall"):
 *   1. `cp template.ts emberfall.ts` and replace every `__HEX__` placeholder
 *      with a real 6-digit hex color (contrast-checked below).
 *   2. Register it: add `'emberfall'` to `THEME_IDS` in `index.ts`, add a
 *      label to `THEME_FALLBACK_LABELS`, and add `emberfall` to the
 *      `THEME_TOKENS` map.
 *   3. Mirror the values as CSS variables: add a
 *      `[data-theme="emberfall"] { --bg: #…; … }` block in `src/index.css`.
 *   4. Add the swatch trio in `index.css` (`--swatch-emberfall-*`) and to the
 *      `swatch` color map in `tailwind.config.ts` for the Settings picker.
 *   5. Map it to the frozen backend enum in `utils/themeBridge.ts`.
 *
 * Quality gates (enforced by `tokens.test.ts`):
 *   - `ink` on `bg` ≥ 4.5:1  · `ink-2` on `bg` ≥ 4.5:1
 *   - `accent` on `bg` ≥ 3:1  · `accent-ink` on `accent` ≥ 4.5:1
 *   - every value is a `#rrggbb` hex string.
 *
 * Keep the soft variants a low-saturation tint of their base hue so the
 * "soft-material" look stays consistent across themes.
 */

import type { ThemeTokens } from './types';

export const template: ThemeTokens = {
  bg: '__HEX__',
  surface: '__HEX__',
  'surface-2': '__HEX__',

  ink: '__HEX__',
  'ink-2': '__HEX__',
  line: '__HEX__',

  accent: '__HEX__',
  'accent-ink': '__HEX__',
  'accent-soft': '__HEX__',
  secondary: '__HEX__',

  success: '__HEX__',
  'success-soft': '__HEX__',
  warning: '__HEX__',
  'warning-soft': '__HEX__',
  danger: '__HEX__',
  'danger-soft': '__HEX__',
  'danger-ink': '__HEX__',
  info: '__HEX__',
  'info-soft': '__HEX__',

  highlight: '__HEX__',
  'highlight-soft': '__HEX__',
  muted: '__HEX__',
  'muted-soft': '__HEX__',
  overlay: '__HEX__',

  arcane: '__HEX__',
  'arcane-soft': '__HEX__',
  nature: '__HEX__',
  'nature-soft': '__HEX__',
  ember: '__HEX__',
  'ember-soft': '__HEX__',
  frost: '__HEX__',
  'frost-soft': '__HEX__',

  'rar-common': '__HEX__',
  'rar-uncommon': '__HEX__',
  'rar-rare': '__HEX__',
  'rar-epic': '__HEX__',
  'rar-legendary': '__HEX__',
  'rar-common-soft': '__HEX__',
  'rar-uncommon-soft': '__HEX__',
  'rar-rare-soft': '__HEX__',
  'rar-epic-soft': '__HEX__',
  'rar-legendary-soft': '__HEX__',
};