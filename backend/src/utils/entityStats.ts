import type { IDynamicStat } from '../types/character.types';

/**
 * Fallback stat sets used when a world was created without the matching
 * resource templates (resourceTemplates / organizationTemplates). Without
 * these, AI-generated entities (NPCs, organizations) could be persisted with an
 * empty `dynamicStats` array — i.e. "missing stats". Every generated entity
 * must be complete, so these defaults guarantee a non-empty, type-correct stat
 * block.
 *
 * AI-provided values are still merged on top of these by the create tools;
 * the defaults only fill the gap when the world has no templates at all.
 */
export const DEFAULT_CHARACTER_STATS: IDynamicStat[] = [
  { k: 'HP', v: 100, t: 'pool', maxV: 100 },
  { k: 'MP', v: 50, t: 'pool', maxV: 50 },
];

export const DEFAULT_ORGANIZATION_STATS: IDynamicStat[] = [
  { k: 'influence', v: 0, t: 'number' },
  { k: 'wealth', v: 0, t: 'number' },
  { k: 'military', v: 0, t: 'number' },
];

/**
 * Find a character's health stat without assuming an English key. World
 * templates deliberately use human-readable names in the story language
 * ("Sinh lực", "Máu", …), so match health-ish keys first, then fall back to
 * the first pool stat (HP is a pool by construction).
 */
const HEALTH_KEY_PATTERN = /hp|health|máu|mau|sinh lực|sinh mệnh|sinh luc|sinh menh|生命|体力|生命值/i;

export function findHealthStat(
  stats: ReadonlyArray<{ k: string; v: string | number | boolean; t: string; maxV?: number }> | undefined | null,
): { k: string; v: string | number | boolean; t: string; maxV?: number } | undefined {
  if (!Array.isArray(stats) || stats.length === 0) return undefined;
  const byKey = stats.filter((s) => HEALTH_KEY_PATTERN.test(s.k));
  return (
    byKey.find((s) => s.t === 'pool') ??
    byKey[0] ??
    stats.find((s) => s.t === 'pool')
  );
}

/**
 * Render a stat block for an agent prompt without losing structure: pools
 * show `current/maximum`, object stats recurse into their children. Accepts
 * the legacy flat Record shape too (older snapshots/test fixtures).
 */
export function formatDynamicStats(
  stats:
    | ReadonlyArray<{ k: string; v: string | number | boolean; t?: string; maxV?: number; children?: unknown }>
    | Record<string, string | number | boolean>
    | undefined
    | null,
): string {
  if (!stats) return '';
  if (!Array.isArray(stats)) {
    return Object.entries(stats).map(([k, v]) => `${k}=${v}`).join(', ');
  }
  const formatOne = (s: { k: string; v: string | number | boolean; t?: string; maxV?: number; children?: unknown }): string => {
    if (s.t === 'object' && Array.isArray(s.children) && s.children.length > 0) {
      const inner = (s.children as Array<{ k: string; v: string | number | boolean; t?: string; maxV?: number; children?: unknown }>)
        .map(formatOne)
        .join(', ');
      return `${s.k}={${inner}}`;
    }
    if (s.t === 'pool' && typeof s.maxV === 'number') return `${s.k}=${s.v}/${s.maxV}`;
    return `${s.k}=${s.v}`;
  };
  return stats.map(formatOne).join(', ');
}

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