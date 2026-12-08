import type { Config } from 'tailwindcss'

/**
 * Tailwind config — extends Tailwind with the Tera-Story design tokens
 * defined in `frontend/src/index.css`.
 *
 * Every value here MUST reference a CSS variable so themes can swap
 * colors / motion timings without rebuilding.
 *
 * Spec: .kite-docs/spec/design-system-spec.md
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // ============================================================
      // Color palette
      // ============================================================
      colors: {
        // Theme-aware neutral surface — v2 tokens (Design/DESIGN.md §1.2)
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        ink: {
          950: 'var(--ink-950)',
          900: 'var(--ink-900)',
          800: 'var(--ink-800)',
          700: 'var(--ink-700)',
          600: 'var(--ink-600)',
          500: 'var(--ink-500)',
          400: 'var(--ink-400)',
          300: 'var(--ink-300)',
          200: 'var(--ink-200)',
          100: 'var(--ink-100)',
          // Semantic aliases from the new token set
          DEFAULT: 'var(--ink)',
          2: 'var(--ink-2)',
          muted: 'var(--ink-2)',
        },
        line: 'var(--line)',
        narration: 'var(--ink)',
        // Warm/parchment palette for story prose
        parchment: {
          50:  'var(--parchment-50)',
          100: 'var(--parchment-100)',
          200: 'var(--parchment-200)',
          900: 'var(--parchment-900)',
        },
        // Primary interactive accent
        accent: {
          950: 'var(--accent-950)',
          900: 'var(--accent-900)',
          400: 'var(--accent-400)',
          500: 'var(--accent-500)',
          600: 'var(--accent-600)',
          300: 'var(--accent-300)',
          DEFAULT: 'var(--accent)',
          ink: 'var(--accent-ink)',
          soft: 'var(--accent-soft)',
        },
        // Legendary/collectible accent (was "gold")
        gold: {
          400: 'var(--gold-400)',
          500: 'var(--gold-500)',
          600: 'var(--gold-600)',
        },
        // Static preview swatches for the settings theme picker — they show
        // all four themes at once, so they cannot depend on the active theme.
        swatch: {
          'mist-bg': 'var(--swatch-mist-bg)',
          'mist-ink': 'var(--swatch-mist-ink)',
          'mist-secondary': 'var(--swatch-mist-secondary)',
          'dusk-bg': 'var(--swatch-dusk-bg)',
          'dusk-ink': 'var(--swatch-dusk-ink)',
          'dusk-secondary': 'var(--swatch-dusk-secondary)',
          'library-bg': 'var(--swatch-library-bg)',
          'library-ink': 'var(--swatch-library-ink)',
          'library-secondary': 'var(--swatch-library-secondary)',
          'moon-bg': 'var(--swatch-moon-bg)',
          'moon-ink': 'var(--swatch-moon-ink)',
          'moon-secondary': 'var(--swatch-moon-secondary)',
        },
        // Theme-aware terrain chips (see design-system/terrain.ts)
        terrain: {
          forest:   'var(--rar-uncommon)',
          mountain: 'var(--rar-common)',
          desert:   'var(--warning)',
          ocean:    'var(--info)',
          plains:   'var(--success)',
          swamp:    'var(--success)',
          tundra:   'var(--muted)',
          volcanic: 'var(--danger)',
          urban:    'var(--rar-common)',
          default:  'var(--muted)',
        },
        // Semantic rarity — per-theme, border + soft fill (no glow)
        rarity: {
          common:    'var(--rarity-common)',
          uncommon:  'var(--rarity-uncommon)',
          rare:      'var(--rarity-rare)',
          epic:      'var(--rarity-epic)',
          legendary: 'var(--rarity-legendary)',
        },
        'rar-common':    'var(--rar-common)',
        'rar-uncommon':  'var(--rar-uncommon)',
        'rar-rare':      'var(--rar-rare)',
        'rar-epic':      'var(--rar-epic)',
        'rar-legendary': 'var(--rar-legendary)',
        // Semantic status — invariant across themes
        status: {
          active:  'var(--status-active)',
          injured: 'var(--status-injured)',
          missing: 'var(--status-missing)',
          dead:    'var(--status-dead)',
        },
        // Semantic roles
        danger:  'var(--danger)',
        success: 'var(--success)',
        info:    'var(--info)',
        warning: 'var(--warning)',
        secondary: 'var(--secondary)',
        // Soft variants + highlight + muted + overlay (theme-aware)
        'success-soft': 'var(--success-soft)',
        'warning-soft': 'var(--warning-soft)',
        'danger-soft':  'var(--danger-soft)',
        'danger-ink':   'var(--danger-ink)',
        destructive:    'var(--danger)',
        'destructive-ink':  'var(--danger-ink)',
        'destructive-soft': 'var(--danger-soft)',
        error:          'var(--danger)',
        'info-soft':    'var(--info-soft)',
        highlight: 'var(--highlight)',
        'highlight-soft': 'var(--highlight-soft)',
        muted: 'var(--muted)',
        'muted-soft': 'var(--muted-soft)',
        overlay: 'var(--overlay)',
        // Context hues — arcane / nature / ember / frost (+ soft fills)
        arcane: { DEFAULT: 'var(--arcane)', soft: 'var(--arcane-soft)' },
        nature: { DEFAULT: 'var(--nature)', soft: 'var(--nature-soft)' },
        ember: { DEFAULT: 'var(--ember)', soft: 'var(--ember-soft)' },
        frost: { DEFAULT: 'var(--frost)', soft: 'var(--frost-soft)' },
        // Rarity soft fills
        'rar-common-soft':    'var(--rar-common-soft)',
        'rar-uncommon-soft':  'var(--rar-uncommon-soft)',
        'rar-rare-soft':      'var(--rar-rare-soft)',
        'rar-epic-soft':      'var(--rar-epic-soft)',
        'rar-legendary-soft': 'var(--rar-legendary-soft)',
        // Scrim — modal/drawer overlay. Replaces bg-black/{50,60,70}.
        scrim: 'var(--scrim)',
      },

      // ============================================================
      // Typography — DESIGN.md §1.3 (self-hosted @fontsource faces)
      // ============================================================
      fontFamily: {
        sans:    ['var(--font-sans)'],
        serif:   ['var(--font-read)'],
        read:    ['var(--font-read)'],
        display: ['var(--font-display)'],
        ui:      ['var(--font-sans)'],
      },
      maxWidth: {
        story:    'var(--measure-read)',
        'story-lg': '75ch',
      },
      lineHeight: {
        story: '1.75',
      },

      // ============================================================
      // Spacing — semantic aliases (used via p-card, px-page-x, etc.)
      // ============================================================
      spacing: {
        card:      'var(--space-card)',        // 1rem
        'card-lg': 'var(--space-card-lg)',     // 1.5rem
        section:   'var(--space-section)',     // 3rem
        'page-x':  'var(--space-page-x)',      // 1rem
        'page-x-lg': 'var(--space-page-x-lg)', // 1.5rem
      },

      // ============================================================
      // Border radius — token-mapped
      // ============================================================
      borderRadius: {
        sm:   'var(--radius-sm)',   // 0.375rem
        md:   'var(--radius-md)',   // 0.5rem
        lg:   'var(--radius-lg)',   // 0.75rem
        xl:   'var(--radius-xl)',   // 1rem
        '2xl': 'var(--radius-2xl)', // 1.5rem
        full: 'var(--radius-full)', // 9999px
      },

      // ============================================================
      // Shadows — token-mapped (includes glow variants)
      // ============================================================
      boxShadow: {
        sm:   'var(--shadow-sm)',
        md:   'var(--shadow-md)',
        lg:   'var(--shadow-lg)',
        xl:   'var(--shadow-xl)',
        glow: 'var(--shadow-glow)',
        gold: 'var(--shadow-gold)',
      },

      // ============================================================
      // Motion — keyframes + named animations (token-mapped durations)
      // DESIGN.md §1.4: hero enters once on load, no scroll-reveal.
      // ============================================================
      keyframes: {
        'fade-in': {
          '0%':   { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'fade-out': {
          '0%':   { opacity: '1' },
          '100%': { opacity: '0' },
        },
        'scale-in': {
          '0%':   { opacity: '0', transform: 'scale(0.98)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'slide-in-right': {
          '0%':   { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'slide-in-left': {
          '0%':   { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'slide-in-top': {
          '0%':   { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'slide-in-bottom': {
          '0%':   { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        /** Hero entrance — applied once via `data-enter` (DESIGN.md §1.4). */
        'enter': {
          '0%':   { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        /** Focus-mode / panel expansion: soft scale, no bounce. */
        'unfold': {
          '0%':   { opacity: '0', transform: 'scaleY(0.98)' },
          '100%': { opacity: '1', transform: 'scaleY(1)' },
        },
      },
      animation: {
        'fade-in':        'fade-in var(--duration-base) var(--ease-standard)',
        'fade-out':       'fade-out var(--duration-base) var(--ease-standard)',
        'scale-in':       'scale-in var(--duration-base) var(--ease-standard)',
        'slide-in-right': 'slide-in-right var(--duration-panel) var(--ease-standard)',
        'slide-in-left':  'slide-in-left var(--duration-panel) var(--ease-standard)',
        'slide-in-top':   'slide-in-top var(--duration-panel) var(--ease-standard)',
        'slide-in-bottom':'slide-in-bottom var(--duration-panel) var(--ease-standard)',
        'enter':          'enter var(--duration-slow) var(--ease-standard) both',
        'unfold':         'unfold var(--duration-panel) var(--ease-standard) both',
      },

      // ============================================================
      // Transition duration — token-mapped
      // DESIGN.md §1.4: 160ms micro / 200ms base / 240ms panel.
      // ============================================================
      transitionDuration: {
        fast:   'var(--duration-fast)',   // 160ms
        base:   'var(--duration-base)',   // 200ms
        slow:   'var(--duration-slow)',   // 240ms
        slower: 'var(--duration-slower)', // 240ms
        panel:  'var(--duration-panel)',  // 240ms
      },

      // ============================================================
      // Transition timing function — token-mapped
      // ============================================================
      transitionTimingFunction: {
        linear:     'var(--ease-linear)',
        standard:   'var(--ease-standard)',
        out:        'var(--ease-out)',
        decelerate: 'var(--ease-decelerate)',
        accelerate: 'var(--ease-accelerate)',
        spring:     'var(--ease-spring)',
      },
    },
  },
  plugins: [],
} satisfies Config
