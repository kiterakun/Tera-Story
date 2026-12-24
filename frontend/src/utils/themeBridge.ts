import {
  DEFAULT_APP_THEME, isAppTheme, isServerTheme,
  type AppTheme, type ServerTheme,
} from '../types/theme';

export { nextTheme } from '../design-system/tokens/themes';

export const THEME_TO_WIRE: Record<AppTheme, ServerTheme> = {
  voyage: 'sepia', ink: 'light', sky: 'cyberpunk', ember: 'dark', astra: 'abyssal',
};

export const WIRE_TO_THEME = Object.fromEntries(
  Object.entries(THEME_TO_WIRE).map(([local, wire]) => [wire, local]),
) as Record<ServerTheme, AppTheme>;

const PREVIOUS = { mist: 'ink', dusk: 'ember', library: 'voyage', moon: 'astra' } as const;
export const FALLBACK_THEME = DEFAULT_APP_THEME;
export const DARK_FALLBACK_THEME = WIRE_TO_THEME.dark;

export function toWireTheme(theme: AppTheme): ServerTheme {
  return THEME_TO_WIRE[isAppTheme(theme) ? theme : FALLBACK_THEME];
}

export function fromWireTheme(value: unknown): AppTheme {
  if (typeof value !== 'string') return FALLBACK_THEME;
  const id = value.trim().toLowerCase();
  if (isAppTheme(id)) return id;
  if (isServerTheme(id)) return WIRE_TO_THEME[id];
  if (Object.hasOwn(PREVIOUS, id)) return PREVIOUS[id as keyof typeof PREVIOUS];
  return FALLBACK_THEME;
}

export function roundtripTheme(theme: AppTheme): AppTheme {
  return fromWireTheme(toWireTheme(theme));
}
