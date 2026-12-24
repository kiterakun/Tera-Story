import { Feather, Flame, Leaf, CloudSun, Orbit } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useUIStore, type AppTheme } from '../../stores/uiStore';
import { APP_THEMES } from '../../types/theme';
import { nextTheme } from '../../utils/themeBridge';
import { THEME_FALLBACK_LABELS } from '../../design-system/tokens/themes';
import { useTranslation } from '../../i18n';

const THEME_ICON: Record<AppTheme, LucideIcon> = {
  voyage: Leaf,
  ink: Feather,
  ember: Flame,
  sky: CloudSun,
  astra: Orbit,
};

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const t = useTranslation();
  const next = nextTheme(theme);
  const Icon = THEME_ICON[theme] ?? Leaf;
  const themeLabels = t.settings?.themeLabels as Record<string, string> | undefined;
  const currentLabel = themeLabels?.[theme] ?? THEME_FALLBACK_LABELS[theme];
  const nextLabel = themeLabels?.[next] ?? THEME_FALLBACK_LABELS[next];
  // i18n may be mocked as a partial object in tests — fall back gracefully.
  const switchLabel = t.layout.switchTheme;

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      data-theme-current={theme}
      aria-label={switchLabel
        .replace('{current}', currentLabel)
        .replace('{next}', nextLabel)}
      className={
        'min-h-[44px] min-w-[44px] rounded-[var(--radius)] gap-1.5 p-2 text-accent ' +
        'hover:text-ink hover:bg-surface ' +
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ' +
        'transition-colors duration-fast ease-standard ' +
        'inline-flex items-center justify-center ' +
        (className ?? '')
      }
    >
      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
      <span className="hidden sm:inline text-sm font-medium whitespace-nowrap">{currentLabel}</span>
    </button>
  );
}

export { APP_THEMES };
