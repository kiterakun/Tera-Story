import catalog from './catalog.json'

export type ThemeId = keyof typeof catalog
export type ThemeTokens = typeof catalog.voyage.colors
export const THEME_IDS: readonly ThemeId[] = Object.keys(catalog) as ThemeId[]
export const THEME_ORDER = THEME_IDS
export const DEFAULT_THEME = 'voyage' satisfies ThemeId
export const DARK_THEMES = THEME_IDS.filter(id => catalog[id].dark)

function byTheme<T>(select: (id: ThemeId) => T): Record<ThemeId, T> {
  return Object.fromEntries(THEME_IDS.map(id => [id, select(id)])) as Record<ThemeId, T>
}

export const THEME_TOKENS = byTheme<ThemeTokens>(id => catalog[id].colors)
export const THEME_FALLBACK_LABELS = byTheme(id => catalog[id].name)

export function nextTheme(current: ThemeId): ThemeId {
  return THEME_IDS[(THEME_IDS.indexOf(current) + 1) % THEME_IDS.length] ?? DEFAULT_THEME
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && Object.hasOwn(catalog, value)
}
