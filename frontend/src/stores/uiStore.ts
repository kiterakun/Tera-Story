import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppTheme } from '../types/theme';
import { DEFAULT_APP_THEME, isAppTheme } from '../types/theme';
import { fromWireTheme, nextTheme } from '../utils/themeBridge';
import { DARK_THEMES, isThemeId } from '../design-system/tokens/themes';

export type { AppTheme };

/** Legacy theme ids still present in some users' localStorage. */
const LEGACY_THEME_IDS = ['light', 'dark', 'cyberpunk', 'sepia', 'abyssal'] as const;

interface UIState {
  theme: AppTheme;
  sidebarOpen: boolean;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
}

/** Applies the theme to <html> — the single DOM touch point for themes. */
function applyThemeToDom(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const themeId = isThemeId(theme) ? theme : DEFAULT_APP_THEME;
  html.dataset.theme = themeId;
  // `dark` class is kept for Tailwind's `dark:` variant parity.
  const isDark = (DARK_THEMES as readonly string[]).includes(themeId);
  html.classList.toggle('dark', isDark);
  html.style.colorScheme = isDark ? 'dark' : 'light';
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      theme: DEFAULT_APP_THEME,
      sidebarOpen: false,
      toggleTheme: () => {
        get().setTheme(nextTheme(get().theme));
      },
      setTheme: (theme) => {
        const resolved = isAppTheme(theme) ? theme : DEFAULT_APP_THEME;
        applyThemeToDom(resolved);
        set({ theme: resolved });
      },
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
    }),
    {
      name: 'tera-story-ui',
      partialize: (state) => ({ theme: state.theme }), // only persist theme
      /**
       * Migration: users who last visited with the old 5 themes have a
       * legacy id persisted. Map it through the bridge instead of
       * resetting them to the default.
       */
      migrate: (persisted) => {
        const raw = (persisted as { theme?: unknown } | null)?.theme;
        const theme: AppTheme = isAppTheme(raw)
          ? raw
          : typeof raw === 'string' && (LEGACY_THEME_IDS as readonly string[]).includes(raw)
            ? fromWireTheme(raw)
            : DEFAULT_APP_THEME;
        return { theme, sidebarOpen: false };
      },
      version: 2,
    },
  ),
);

/** Applies the persisted theme on boot — call once before first paint. */
export function initTheme(): void {
  const theme = useUIStore.getState().theme;
  applyThemeToDom(theme);
}