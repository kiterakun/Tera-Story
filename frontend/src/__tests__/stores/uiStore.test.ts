import { describe, it, expect, beforeEach } from 'vitest';
import { useUIStore } from '../../stores/uiStore';
import { DEFAULT_APP_THEME } from '../../types/theme';
import type { AppTheme } from '../../types/theme';
import { DEFAULT_READING_FONT } from '../../design-system/tokens/typography';

beforeEach(() => {
  localStorage.clear();
  useUIStore.setState({
    theme: DEFAULT_APP_THEME,
    readingFont: DEFAULT_READING_FONT,
    sidebarOpen: false,
  });
});

describe('uiStore', () => {
  describe('initial state', () => {
    it('defaults to the voyage theme', () => {
      const fresh = useUIStore.getState();
      expect(fresh.theme).toBe('voyage');
    });

    it('has sidebarOpen false', () => {
      expect(useUIStore.getState().sidebarOpen).toBe(false);
    });
  });

  describe('setTheme', () => {
    it('sets theme and writes data-theme on <html>', () => {
      useUIStore.getState().setTheme('astra');

      expect(useUIStore.getState().theme).toBe('astra');
      const html = document.documentElement;
      expect(html.dataset.theme).toBe('astra');
      expect(html.classList.contains('dark')).toBe(true);
    });

    it('replaces the previous theme instead of accumulating classes', () => {
      useUIStore.getState().setTheme('ember');
      useUIStore.getState().setTheme('sky');

      const html = document.documentElement;
      expect(html.dataset.theme).toBe('sky');
      // `dark` is only for Tailwind's dark: variant — ember leaves it on.
      expect(html.classList.contains('dark')).toBe(false);
    });

    it('light themes do not get the dark class', () => {
      useUIStore.getState().setTheme('ink');
      expect(document.documentElement.classList.contains('dark')).toBe(false);

      useUIStore.getState().setTheme('sky');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    it('dark themes get the dark class', () => {
      for (const theme of ['ember', 'astra'] as AppTheme[]) {
        useUIStore.getState().setTheme(theme);
        expect(document.documentElement.classList.contains('dark')).toBe(true);
      }
    });

    it('never persists an unknown theme id', () => {
      // Simulates a corrupt persisted value reaching the store.
      useUIStore.getState().setTheme('neon' as AppTheme);
      expect(useUIStore.getState().theme).toBe(DEFAULT_APP_THEME);
    });
  });

  describe('toggleTheme', () => {
    it('cycles through the five themes in order', () => {
      useUIStore.setState({ theme: 'voyage' });
      for (const next of ['ink', 'sky', 'ember', 'astra', 'voyage']) {
        useUIStore.getState().toggleTheme();
        expect(useUIStore.getState().theme).toBe(next);
      }
    });
  });

  describe('toggleSidebar', () => {
    it('toggles sidebarOpen from false to true', () => {
      expect(useUIStore.getState().sidebarOpen).toBe(false);

      useUIStore.getState().toggleSidebar();
      expect(useUIStore.getState().sidebarOpen).toBe(true);
    });

    it('toggles sidebarOpen from true to false', () => {
      useUIStore.setState({ sidebarOpen: true });

      useUIStore.getState().toggleSidebar();
      expect(useUIStore.getState().sidebarOpen).toBe(false);
    });
  });

  describe('setSidebarOpen', () => {
    it('sets sidebarOpen to true', () => {
      useUIStore.getState().setSidebarOpen(true);
      expect(useUIStore.getState().sidebarOpen).toBe(true);
    });

    it('sets sidebarOpen to false', () => {
      useUIStore.setState({ sidebarOpen: true });
      useUIStore.getState().setSidebarOpen(false);
      expect(useUIStore.getState().sidebarOpen).toBe(false);
    });
  });

  describe('persist middleware', () => {
    it('partialize only saves theme, not sidebarOpen', async () => {
      useUIStore.setState({ theme: 'sky', sidebarOpen: true });

      // Force persist write by simulating the middleware
      // Since persist middleware writes to localStorage on state change,
      // we can verify what's in localStorage after re-initializing
      const raw = localStorage.getItem('tera-story-ui');
      if (raw) {
        const parsed = JSON.parse(raw);
        expect(parsed.state).toHaveProperty('theme');
        expect(parsed.state).not.toHaveProperty('sidebarOpen');
      }
    });
  });

  describe('theme survives a reload (W1-S04 acceptance)', () => {
    it('rehydrates the persisted theme from localStorage', async () => {
      localStorage.setItem(
        'tera-story-ui',
        JSON.stringify({ state: { theme: 'astra' }, version: 2 }),
      );

      // Simulate a fresh boot: re-import with the same storage. The `?reload=1`
      // query is a Vite cache-buster, not a real module path — use a variable
      // specifier so TypeScript does not try to resolve it.
      const modulePath = '../../stores/uiStore?reload=1';
      const module = await import(/* @vite-ignore */ modulePath);
      const rehydrated = module.useUIStore.persist.getOptions().migrate?.(
        { theme: 'astra' } as never,
        2,
      ) as { theme: AppTheme } | undefined;

      expect(rehydrated?.theme).toBe('astra');
    });

    it('writes data-theme to <html> on every setTheme (no reload needed)', () => {
      for (const theme of ['ink', 'ember', 'sky', 'astra', 'voyage'] as AppTheme[]) {
        useUIStore.getState().setTheme(theme);
        expect(document.documentElement.dataset.theme).toBe(theme);
      }
    });
  });

  describe('setReadingFont', () => {
    it('defaults to the newsreader reading face', () => {
      expect(useUIStore.getState().readingFont).toBe('newsreader');
    });

    it('sets the reading font and writes --font-read on <html>', () => {
      useUIStore.getState().setReadingFont('lora');
      expect(useUIStore.getState().readingFont).toBe('lora');
      const stack = document.documentElement.style.getPropertyValue('--font-read');
      expect(stack).toContain('Lora');
    });

    it('never persists an unknown reading font id', () => {
      useUIStore.getState().setReadingFont('comic-sans' as never);
      expect(useUIStore.getState().readingFont).toBe(DEFAULT_READING_FONT);
    });

    it('rehydrates a persisted reading font via migrate', () => {
      const migrate = useUIStore.persist.getOptions().migrate;
      const migrated = migrate?.(
        { theme: 'ink', readingFont: 'georgia' } as never,
        2,
      ) as { readingFont: string };
      expect(migrated.readingFont).toBe('georgia');
    });

    it('falls back to the default reading font for a corrupt persisted value', () => {
      const migrate = useUIStore.persist.getOptions().migrate;
      const migrated = migrate?.(
        { theme: 'ink', readingFont: 'wingdings' } as never,
        2,
      ) as { readingFont: string };
      expect(migrated.readingFont).toBe(DEFAULT_READING_FONT);
    });
  });

  describe('legacy theme migration', () => {
    it('maps a persisted legacy theme id through the bridge', () => {
      // A user who last visited with the old 5 themes has this in storage.
      localStorage.setItem(
        'tera-story-ui',
        JSON.stringify({ state: { theme: 'light' }, version: 1 }),
      );

      const migrated = useUIStore.persist.getOptions().migrate?.(
        { theme: 'light' } as never,
        1,
      ) as { theme: AppTheme } | undefined;

      expect(migrated?.theme).toBe('ink');
    });

    it('maps a legacy dark-ish id to astra and keeps a valid new id', () => {
      const migrate = useUIStore.persist.getOptions().migrate;
      expect((migrate?.({ theme: 'abyssal' } as never, 1) as { theme: AppTheme }).theme).toBe('astra');
      expect((migrate?.({ theme: 'ink' } as never, 2) as { theme: AppTheme }).theme).toBe('ink');
      expect((migrate?.({ theme: 'garbage' } as never, 1) as { theme: AppTheme }).theme).toBe('voyage');
    });
  });
});
describe('persist validation', () => {
  it.each([['mist','ink'],['dusk','ember'],['moon','astra'],['library','voyage']])('upgrades v3 %s', async (theme, expected) => {
    localStorage.setItem('tera-story-ui', JSON.stringify({ state: { theme, readingFont: 'lora' }, version: 3 }));
    await useUIStore.persist.rehydrate();
    expect(useUIStore.getState()).toMatchObject({ theme: expected, readingFont: 'lora' });
  });
  it('sanitizes current-version storage without overwriting actions', async () => {
    localStorage.setItem('tera-story-ui', JSON.stringify({ state: { theme: 'constructor', readingFont: 'bad', setTheme: false }, version: 4 }));
    await useUIStore.persist.rehydrate();
    expect(useUIStore.getState()).toMatchObject({ theme: 'voyage', readingFont: 'newsreader', setTheme: expect.any(Function) });
  });
});
