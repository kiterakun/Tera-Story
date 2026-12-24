export {
  THEME_IDS as APP_THEMES,
  DEFAULT_THEME as DEFAULT_APP_THEME,
  isThemeId as isAppTheme,
  type ThemeId as AppTheme,
} from '../design-system/tokens/themes';

export type ServerTheme = 'light' | 'dark' | 'cyberpunk' | 'sepia' | 'abyssal';

export function isServerTheme(value: unknown): value is ServerTheme {
  return (
    typeof value === 'string' &&
    ['light', 'dark', 'cyberpunk', 'sepia', 'abyssal'].includes(value)
  );
}
