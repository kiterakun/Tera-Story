import type { IDynamicStat } from '../types/character.types';

/** Structural minimum of a resource template needed for merge validation. */
export interface StatTemplateLike {
  key: string;
  type: string;
  min?: number;
  max?: number;
  options?: string[];
  children?: StatTemplateLike[];
}

function resolveByPath<T extends { k: string; children?: T[] }>(
  items: T[] | undefined,
  parts: string[],
): T | undefined {
  let current: T[] | undefined = items;
  let found: T | undefined;
  for (const part of parts) {
    found = current?.find((s) => s.k === part);
    if (!found) return undefined;
    current = found.children;
  }
  return found;
}

function resolveTemplateByPath(
  templates: StatTemplateLike[] | undefined,
  parts: string[],
): StatTemplateLike | undefined {
  let current: StatTemplateLike[] | undefined = templates;
  let found: StatTemplateLike | undefined;
  for (const part of parts) {
    found = current?.find((t) => t.key === part);
    if (!found) return undefined;
    current = found.children;
  }
  return found;
}

/**
 * Merge AI-provided stat values (flat record, dot-notation for object
 * children like "equipment.weapon") into template-initialised stats.
 *
 * Values are validated/clamped against the matching template: numbers and
 * progress clamp to [min,max] / [0,100], pools clamp to [0, maxV], enums
 * outside options keep the default. Unknown keys are reported as warnings
 * instead of being silently dropped (the old bare-key recursion never
 * matched dot-notation keys at all, and no range validation existed).
 */
export function mergeAiStatsWithTemplates(
  stats: IDynamicStat[],
  templates: StatTemplateLike[] | undefined,
  aiStats: Record<string, string | number>,
): { warnings: string[] } {
  const warnings: string[] = [];
  for (const [rawKey, aiValue] of Object.entries(aiStats)) {
    const parts = rawKey.split('.').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) continue;
    const stat = resolveByPath(stats, parts);
    if (!stat) {
      warnings.push(`Unknown stat key "${rawKey}" ignored.`);
      continue;
    }
    if (stat.t === 'object') {
      warnings.push(`Stat "${rawKey}" is an object — set its children with dot notation (e.g. "${rawKey}.child").`);
      continue;
    }
    const tpl = resolveTemplateByPath(templates, parts);

    if (stat.t === 'number' || stat.t === 'progress' || stat.t === 'pool') {
      const num = typeof aiValue === 'string' ? Number(aiValue) : aiValue;
      if (typeof num !== 'number' || Number.isNaN(num)) {
        warnings.push(`Stat "${rawKey}" needs a numeric value — kept the default.`);
        continue;
      }
      let clamped = num;
      if (stat.t === 'progress') {
        clamped = Math.min(100, Math.max(0, clamped));
      } else if (stat.t === 'pool') {
        const cap = stat.maxV ?? tpl?.max;
        clamped = Math.max(0, clamped);
        if (cap !== undefined && clamped > cap) clamped = cap;
      } else {
        if (tpl?.min !== undefined && clamped < tpl.min) clamped = tpl.min;
        if (tpl?.max !== undefined && clamped > tpl.max) clamped = tpl.max;
      }
      if (clamped !== num) warnings.push(`Stat "${rawKey}" clamped from ${num} to ${clamped}.`);
      stat.v = clamped;
    } else if (stat.t === 'enum') {
      const value = String(aiValue);
      if (tpl?.options && tpl.options.length > 0 && !tpl.options.includes(value)) {
        warnings.push(`Stat "${rawKey}" value "${value}" is not one of: ${tpl.options.join(', ')} — kept the default.`);
        continue;
      }
      stat.v = value;
    } else {
      stat.v = String(aiValue);
    }
  }
  return { warnings };
}
