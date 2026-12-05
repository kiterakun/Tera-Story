# Theme tokens

The single source of truth for Tera-Story color themes. Each theme is one file;
`template.ts` is the copy-paste starter; `index.ts` aggregates them and owns the
ids, labels and dark-theme list. `src/index.css` mirrors every value as a CSS
variable (`[data-theme="…"]` blocks), and
`src/__tests__/design-system/tokens.test.ts` enforces that the two stay in sync.

```
themes/
├── types.ts      # ThemeTokens — the 37-token contract every theme satisfies
├── template.ts   # copy this to add a theme (all values are __HEX__ placeholders)
├── mist.ts       # default, light — morning fog on warm paper
├── dusk.ts       # dark, warm — amber twilight on umber
├── library.ts    # light — aged paper, dusty teal ink
├── moon.ts       # dark, cool — sea glass over deep teal
├── index.ts      # THEME_IDS · THEME_TOKENS · labels · nextTheme · isThemeId
└── README.md
```

## The 37 tokens

| Group | Tokens |
|-------|--------|
| Surfaces | `bg` `surface` `surface-2` |
| Text | `ink` `ink-2` `line` |
| Accent | `accent` `accent-ink` `accent-soft` `secondary` |
| Semantic | `success` `warning` `danger` `info` (+ `-soft` each) |
| Highlight / muted / overlay | `highlight` `muted` `overlay` (+ `-soft` for highlight & muted) |
| Context hues | `arcane` `nature` `ember` `frost` (+ `-soft` each) |
| Rarity | `rar-common` … `rar-legendary` (+ `-soft` each) |

The **context hues** (`arcane` = magic, `nature` = wild/growth, `ember` = fire/warmth,
`frost` = ice/cold) exist so UI can color-match many narrative situations without
reusing a semantic status color and diluting its meaning.

## Add a color to every theme

1. Add the key (and a `-soft` companion if it needs a fill) to `ThemeTokens` in `types.ts`.
2. Add it to `template.ts`.
3. Add a value to each theme file (`mist.ts`, `dusk.ts`, `library.ts`, `moon.ts`).
4. Add `--key: #HEX;` to every `[data-theme]` block in `src/index.css`.
5. Extend `TOKEN_KEYS` in `tokens/contract.ts` so the contract test checks it.
6. (Optional) expose it as a Tailwind utility in `tailwind.config.ts` → `colors`.

Run `npx vitest run src/__tests__/design-system/tokens.test.ts` — it fails if any
theme is missing the token or if the CSS and TS values drift apart.

## Add a whole new theme

1. `cp template.ts <id>.ts` and fill in real hex values.
2. Register it in `index.ts`: add to `THEME_IDS`, `THEME_FALLBACK_LABELS`, `THEME_TOKENS`.
3. Mirror it in `index.css`: a `[data-theme="<id>"] { … }` block + `--swatch-<id>-*`.
4. Add the swatch trio to `tailwind.config.ts` → `colors.swatch` and to
   `SettingsPage` `THEME_SWATCH` / `ThemeToggle` `THEME_ICON`.
5. Map it to the frozen backend enum in `utils/themeBridge.ts`.
6. Add i18n `settings.themeLabels.<id>` (en + vi).

## Quality gates (enforced by the contract test)

- Every value is a `#rrggbb` hex string.
- `ink` on `bg` ≥ 4.5:1 and `ink-2` on `bg` ≥ 4.5:1 (body text, WCAG AA).
- `accent` on `bg` ≥ 3:1 (non-text UI) and `accent-ink` on `accent` ≥ 4.5:1 (buttons).
- Keep `-soft` variants a low-saturation tint of their base hue for the soft-material look.
- `dark` themes must be listed in `DARK_THEMES` (drives `color-scheme`).