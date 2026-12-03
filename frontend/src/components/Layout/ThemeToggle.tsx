/**
 * ThemeToggle — cycles the 4 new themes (mist → dusk → library → moon).
 *
 * Icon-only button with an accessible label that names the current and
 * next theme. The cycle order and labels are shared with the Settings
 * theme picker (i18n namespace `settings`).
 */

import { Sun, Moon, BookOpen, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useUIStore, type AppTheme } from '../../stores/uiStore';
import { APP_THEMES } from '../../types/theme';
import { nextTheme } from '../../utils/themeBridge';
import { THEME_FALLBACK_LABELS } from '../../design-system/tokens/themes';
import { useTranslation } from '../../i18n';

const THEME_ICON: Record<AppTheme, LucideIcon> = {
  mist: Sun,
  dusk: Moon,
  library: BookOpen,
  moon: Sparkles,
};

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const t = useTranslation();
  const next = nextTheme(theme);
  const Icon = THEME_ICON[theme] ?? Sun;
  const themeLabels = t.settings?.themeLabels as Record<string, string> | undefined;
  const currentLabel = themeLabels?.[theme] ?? THEME_FALLBACK_LABELS[theme];
  const nextLabel = themeLabels?.[next] ?? THEME_FALLBACK_LABELS[next];
  // i18n may be mocked as a partial object in tests — fall back gracefully.
  const switchLabel = t.layout?.switchTheme ?? 'Switch theme (current: {current}, next: {next})';

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      data-theme-current={theme}
      aria-label={switchLabel
        .replace('{current}', currentLabel)
        .replace('{next}', nextLabel)}
      className={
        'min-h-[44px] min-w-[44px] rounded-lg p-2 text-ink-200 ' +
        'hover:text-ink-100 hover:bg-ink-800 ' +
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ' +
        'transition-colors duration-fast ease-standard ' +
        'inline-flex items-center justify-center ' +
        (className ?? '')
      }
    >
      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
      <span className="sr-only">{`${currentLabel} → ${nextLabel}`}</span>
    </button>
  );
}

export { APP_THEMES };