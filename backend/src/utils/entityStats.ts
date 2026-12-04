import type { IDynamicStat } from '../types/character.types';

/**
 * Fallback stat sets used when a world was created without the matching
 * resource templates (resourceTemplates / locationResourceTemplates /
 * organizationTemplates). Without these, AI-generated entities (NPCs,
 * locations, organizations) could be persisted with an empty `dynamicStats`
 * array — i.e. "missing stats". Every generated entity must be complete, so
 * these defaults guarantee a non-empty, type-correct stat block.
 *
 * AI-provided values are still merged on top of these by the create tools;
 * the defaults only fill the gap when the world has no templates at all.
 */
export const DEFAULT_CHARACTER_STATS: IDynamicStat[] = [
  { k: 'HP', v: 100, t: 'pool', maxV: 100 },
  { k: 'MP', v: 50, t: 'pool', maxV: 50 },
];

export const DEFAULT_LOCATION_STATS: IDynamicStat[] = [
  { k: 'danger_level', v: 1, t: 'number' },
  { k: 'population', v: 0, t: 'number' },
  { k: 'defense', v: 0, t: 'number' },
];

export const DEFAULT_ORGANIZATION_STATS: IDynamicStat[] = [
  { k: 'influence', v: 0, t: 'number' },
  { k: 'wealth', v: 0, t: 'number' },
  { k: 'military', v: 0, t: 'number' },
];

/**
 * True when a stat block carries at least one renderable field. An `object`
 * stat with no children is treated as empty (it renders nothing useful).
 */
export function hasUsableStats(stats: IDynamicStat[] | undefined | null): boolean {
  if (!Array.isArray(stats) || stats.length === 0) return false;
  return stats.some((s) => s.t !== 'object' || (Array.isArray(s.children) && s.children.length > 0));
}

/**
 * Non-blocking completeness check for generated content. Logs a clear error
 * when an entity was persisted without usable stats so the gap is visible in
 * the server logs (mirrors the non-blocking `validateToolOutput` philosophy).
 * Returns the same stats array so it can wrap a value inline.
 */
export function validateEntityStats<T extends IDynamicStat[]>(
  stats: T,
  entityType: string,
  name: string,
): T {
  if (!hasUsableStats(stats)) {
    console.error(
      `[entityStats] ${entityType} "${name}" was created without usable dynamicStats — ` +
        'check that the world resource templates loaded and defaults were applied.',
    );
  }
  return stats;
}