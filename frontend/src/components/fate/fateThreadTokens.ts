/**
 * Fate-thread presentation — token-driven, no literal hues in components.
 *
 * W4-S02 must-do: "màu theo token". The graph is SVG, which accepts both
 * `fill`/`stroke` attribute strings AND CSS classes. Every node, edge and
 * swatch in the Fate Threads surface now reads the semantic tokens
 * (`--accent`, `--secondary`, `--line`, `--ink`, `--ink-2`) through
 * `var(--…)`, so all four themes resolve automatically.
 *
 * The previous `FATE_THREAD_COLORS` map hard-coded amber/gray hex
 * (`#D4A843`, `#6B7280`, …) — identical in every theme, which is exactly
 * what the soft-material redesign replaces. It stays exported (other
 * canvas consumers still read it) but is NOT used by this surface.
 */

/** CSS `var()` references — safe to drop straight into SVG attributes. */
export const FATE_THREAD_TOKENS = {
  /** The path the player actually walked. */
  chosen: 'var(--accent)',
  /** A branch not taken. */
  inactive: 'var(--ink-2)',
  /** The node the player is standing on right now. */
  current: 'var(--accent)',
  /** Secondary text on the current node. */
  currentSub: 'var(--ink-2)',
  /** Any other (ghost / historical) node. */
  other: 'var(--line)',
  otherText: 'var(--ink-2)',
  /** Node body fill — surface so themes stay soft. */
  node: 'var(--surface-2)',
  textCurrent: 'var(--ink)',
  /** Minimap frame + viewport rect. */
  minimapFrame: 'var(--line)',
} as const;

/** Tailwind classes for the HTML legend swatches (mirror the SVG vars). */
export const FATE_THREAD_SWATCH_CLASS = {
  current: 'bg-accent',
  ghost: 'bg-ink-2',
} as const;

/** Tailwind text/border classes for chips in the HTML layer. */
export const FATE_THREAD_CHIP_CLASS = {
  currentText: 'text-accent',
  currentChip: 'bg-accent-soft border-accent/30 text-accent',
  ghostText: 'text-ink-2',
  ghostChip: 'bg-surface-2 border-line text-ink-2',
  completedChip: 'bg-success/10 border-success/30 text-success',
} as const;