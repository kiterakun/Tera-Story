import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppTheme } from '../types/theme';
import { DEFAULT_APP_THEME, isAppTheme } from '../types/theme';
import { fromWireTheme, nextTheme } from '../utils/themeBridge';
import { DARK_THEMES, isThemeId } from '../design-system/tokens/themes';
import {
  DEFAULT_READING_FONT,
  getReadingStack,
  isReadingFontId,
  type ReadingFontId,
} from '../design-system/tokens/typography';

export type { AppTheme, ReadingFontId };

function preferences(value: unknown) {
  const raw = value as { theme?: unknown; readingFont?: unknown } | null;
  return {
    theme: fromWireTheme(raw?.theme),
    readingFont: isReadingFontId(raw?.readingFont) ? raw.readingFont : DEFAULT_READING_FONT,
  };
}

interface UIState {
  theme: AppTheme;
  readingFont: ReadingFontId;
  sidebarOpen: boolean;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setReadingFont: (font: ReadingFontId) => void;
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

/** Applies the reading-font stack to <html> — single DOM touch point for type. */
function applyReadingFontToDom(font: ReadingFontId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--font-read', getReadingStack(font));
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      theme: DEFAULT_APP_THEME,
      readingFont: DEFAULT_READING_FONT,
      sidebarOpen: false,
      toggleTheme: () => {
        get().setTheme(nextTheme(get().theme));
      },
      setTheme: (theme) => {
        const resolved = isAppTheme(theme) ? theme : DEFAULT_APP_THEME;
        applyThemeToDom(resolved);
        set({ theme: resolved });
      },
      setReadingFont: (font) => {
        const resolved = isReadingFontId(font) ? font : DEFAULT_READING_FONT;
        applyReadingFontToDom(resolved);
        set({ readingFont: resolved });
      },
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
    }),
    {
      name: 'tera-story-ui',
      partialize: (state) => ({ theme: state.theme, readingFont: state.readingFont }),
      migrate: preferences,
      // Persist skips migration for matching versions. Validate even then.
      merge: (saved, current) => ({ ...current, ...preferences(saved) }),
      version: 4,
    },
  ),
);

/** Applies the persisted theme + reading font on boot — call once before first paint. */
export function initTheme(): void {
  const { theme, readingFont } = useUIStore.getState();
  applyThemeToDom(theme);
  applyReadingFontToDom(readingFont);
}
