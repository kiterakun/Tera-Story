/**
 * Terrain color map — theme-aware design tokens only.
 *
 * Every entry resolves through a CSS custom property, so terrain chips follow
 * the active theme (voyage / ink / sky / ember / astra). The matching Tailwind
 * utilities (`bg-terrain-*`) are declared in `tailwind.config.ts` so callers
 * never need inline styles or hex literals.
 */

export type TerrainType =
  | 'forest'
  | 'mountain'
  | 'desert'
  | 'ocean'
  | 'plains'
  | 'swamp'
  | 'tundra'
  | 'volcanic'
  | 'urban'
  | 'default';

/** CSS variable references — the token source of truth lives in index.css. */
export const TERRAIN_COLORS: Record<TerrainType, string> = {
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
};

/** Tailwind class equivalents for `TERRAIN_COLORS`, used by chips/badges. */
export const TERRAIN_COLOR_CLASSES: Record<TerrainType, string> = {
  forest:   'bg-terrain-forest',
  mountain: 'bg-terrain-mountain',
  desert:   'bg-terrain-desert',
  ocean:    'bg-terrain-ocean',
  plains:   'bg-terrain-plains',
  swamp:    'bg-terrain-swamp',
  tundra:   'bg-terrain-tundra',
  volcanic: 'bg-terrain-volcanic',
  urban:    'bg-terrain-urban',
  default:  'bg-terrain-default',
};

/** Resolve a terrain color class by name, falling back to `default`. */
export function terrainColorClass(terrain: string | undefined | null): string {
  if (!terrain) return TERRAIN_COLOR_CLASSES.default;
  return TERRAIN_COLOR_CLASSES[terrain as TerrainType] ?? TERRAIN_COLOR_CLASSES.default;
}

/**
 * Resolve a terrain CSS color by name, falling back to `default`.
 * Kept for non-React consumers (canvas/SVG); React should prefer
 * `terrainColorClass` so no inline style is needed.
 */
export function getTerrainColor(terrain: string | undefined | null): string {
  if (!terrain) return TERRAIN_COLORS.default;
  return TERRAIN_COLORS[terrain as TerrainType] ?? TERRAIN_COLORS.default;
}
