import type { IDynamicStat } from '../types/character.types';

/**
 * Fallback stat sets for worlds created before template validation existed
 * (resourceTemplates / organizationTemplates are now mandatory ≥1 at world
 * creation). Kept only so legacy/empty-template worlds never crash combat or
 * creation paths; new worlds always carry real templates.
 *
 * NOTE: there is deliberately NO implicit "fill every NPC with HP/MP" path
 * anymore — NPC sheets are AI-chosen subsets (see statMerge). These constants
 * only serve the protagonist strict-build fallback for template-less worlds.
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
 * Health-ish stat keys in the languages worlds are generated in. World
 * templates use human-readable names ("Sinh lực", "Máu", …), so matching is by
 * key, never by position inside the array.
 */
export const HEALTH_KEY_PATTERN =
  /(hp|health|hit points?|máu|mau|sinh lực|sinh mệnh|sinh luc|sinh menh|tử khí|生命|体力|生命值|sức khỏe|suc khoe)/i;

/** True when a stat key reads as a health stat. */
export function isHealthKey(k: string): boolean {
  return HEALTH_KEY_PATTERN.test(k.trim());
}

export interface HealthStatLike {
  k: string;
  v: string | number | boolean;
  t: string;
  maxV?: number;
}

export interface TemplateLike {
  key: string;
  type: string;
  min?: number;
  max?: number;
  defaultValue?: string | number;
  options?: string[];
  children?: TemplateLike[];
}

/** Resolve the template for a top-level stat key (undefined for legacy/custom stats). */
function templateForKey(templates: ReadonlyArray<TemplateLike> | undefined, key: string): TemplateLike | undefined {
  return templates?.find((t) => t.key === key);
}

/**
 * Resolve a character's health (current + cap) from its dynamicStats.
 *
 * Priority: health-keyed `pool` → health-keyed `number` (cap from the
 * template's hard `max`). There is deliberately NO "first pool" fallback:
 * silently treating e.g. MP as HP corrupts sync. `null` means "this character
 * has no health statistic" — combat must then fall back to AI-declared HP for
 * the encounter only, without inventing a new sheet statistic.
 */
export function resolveHealthStat(
  stats: ReadonlyArray<HealthStatLike> | undefined | null,
  templates?: ReadonlyArray<TemplateLike>,
): { k: string; t: string; current: number; cap: number } | null {
  if (!Array.isArray(stats) || stats.length === 0) return null;
  const byKey = stats.filter((s) => isHealthKey(s.k));
  const tpl = (k: string) => templateForKey(templates, k);

  const pool = byKey.find((s) => s.t === 'pool');
  if (pool) {
    const current = typeof pool.v === 'number' ? pool.v : Number(pool.v) || 0;
    const cap = pool.maxV ?? tpl(pool.k)?.max ?? current;
    return { k: pool.k, t: pool.t, current, cap: Math.max(cap, 0) };
  }

  const numeric = byKey.find((s) => s.t === 'number' || s.t === 'progress');
  if (numeric) {
    const current = typeof numeric.v === 'number' ? numeric.v : Number(numeric.v) || 0;
    const cap = tpl(numeric.k)?.max ?? current;
    return { k: numeric.k, t: numeric.t, current, cap: Math.max(cap, 0) };
  }

  return null;
}

/**
 * Back-compat wrapper: returns the raw health stat entry (pool preferred,
 * then any health-keyed stat). Prefer `resolveHealthStat` in new code.
 */
export function findHealthStat(
  stats: ReadonlyArray<HealthStatLike> | undefined | null,
): HealthStatLike | undefined {
  if (!Array.isArray(stats) || stats.length === 0) return undefined;
  const byKey = stats.filter((s) => isHealthKey(s.k));
  return byKey.find((s) => s.t === 'pool') ?? byKey[0];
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

/** One template line for agent prompts; recurses into object children. */
function formatTemplateLine(tpl: TemplateLike, prefix = '', lines: string[]): void {
  let desc = `- ${prefix}${tpl.key} (${tpl.type}`;
  if (tpl.min !== undefined) desc += `, min: ${tpl.min}`;
  if (tpl.max !== undefined) desc += `, max: ${tpl.max}`;
  if (tpl.defaultValue !== undefined) desc += `, default: ${tpl.defaultValue}`;
  if (tpl.options && tpl.options.length > 0) desc += `, options: ${tpl.options.join('|')}`;
  if (isHealthKey(tpl.key)) desc += ', HEALTH stat';
  desc += ')';
  lines.push(desc);
  for (const child of tpl.children ?? []) {
    formatTemplateLine(child, `${prefix}${tpl.key}.`, lines);
  }
}

/**
 * Render resource templates for an agent prompt with nested object children
 * expanded as dot-paths ("equipment.weapon"). Shared by Writer Pass 2,
 * Context and support enrichment so every agent sees the exact keys it may
 * legally send.
 */
export function formatResourceTemplates(templates: ReadonlyArray<TemplateLike> | undefined | null): string {
  if (!templates || templates.length === 0) return 'No resource templates defined.';
  const lines: string[] = [];
  for (const tpl of templates) formatTemplateLine(tpl, '', lines);
  return lines.join('\n');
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
