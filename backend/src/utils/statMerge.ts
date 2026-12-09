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

/**
 * A value an AI may send for one stat: a plain scalar, or for pools an object
 * carrying the current value and optionally this entity's new cap (`maxV`).
 * This merge is an UPDATE path over an existing sheet: a bare pool scalar only
 * changes `v` (clamped to the sheet's current cap); the cap moves only when
 * `maxV` is sent explicitly. Fresh-entity full-strength semantics live in the
 * subset creation builder (`buildSubsetStatsFromRecord`).
 */
export type AiStatValue = string | number | { value: string | number; maxV?: number };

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

function isPoolValueObject(v: unknown): v is { value: string | number; maxV?: number } {
  return typeof v === 'object' && v !== null && 'value' in (v as Record<string, unknown>);
}

/**
 * Merge AI-provided stat values (flat record, dot-notation for object
 * children like "equipment.weapon") into template-initialised stats.
 *
 * Values are validated/clamped against the matching template:
 * - numbers clamp to [min,max], progress to [0,100];
 * - pools clamp to [min, cap] where cap is the explicitly sent `maxV`, else the
 *   sheet's current `maxV`, else the template hard ceiling; a bare number never
 *   moves the cap (creation-time "full strength" semantics are in the subset
 *   builder, not here);
 * - enums outside options keep the current value and warn.
 * Unknown keys are reported as warnings instead of being silently dropped.
 * `appliedKeys` lists every key whose value was actually written (dot-path
 * form), so callers can tell real progress from warnings.
 */
export function mergeAiStatsWithTemplates(
  stats: IDynamicStat[],
  templates: StatTemplateLike[] | undefined,
  aiStats: Record<string, AiStatValue>,
): { warnings: string[]; appliedKeys: string[] } {
  const warnings: string[] = [];
  const appliedKeys: string[] = [];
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
    const dotted = parts.join('.');

    if (stat.t === 'number' || stat.t === 'progress' || stat.t === 'pool') {
      const poolObj = isPoolValueObject(aiValue) ? aiValue : null;
      const rawNum = poolObj ? poolObj.value : aiValue;
      const num = typeof rawNum === 'string' ? Number(rawNum) : rawNum;
      if (typeof num !== 'number' || Number.isNaN(num)) {
        warnings.push(`Stat "${rawKey}" needs a numeric value — kept the current value.`);
        continue;
      }
      if (stat.t === 'progress') {
        const clamped = Math.min(100, Math.max(0, num));
        if (clamped !== num) warnings.push(`Stat "${rawKey}" clamped from ${num} to ${clamped}.`);
        stat.v = clamped;
      } else if (stat.t === 'pool') {
        const hardMax = tpl?.max;
        const min = tpl?.min ?? 0;
        let nextMax = poolObj?.maxV;
        if (nextMax !== undefined) {
          if (typeof nextMax !== 'number' || Number.isNaN(nextMax)) {
            warnings.push(`Stat "${rawKey}" maxV must be a number — keeping the current cap.`);
            nextMax = undefined;
          } else {
            if (hardMax !== undefined && nextMax > hardMax) {
              warnings.push(`Stat "${rawKey}" maxV clamped from ${nextMax} to the template ceiling ${hardMax}.`);
              nextMax = hardMax;
            }
            if (nextMax < min) {
              warnings.push(`Stat "${rawKey}" maxV raised from ${nextMax} to the template minimum ${min}.`);
              nextMax = min;
            }
          }
        }
        // Update path: the cap is the explicitly sent maxV, else the sheet's
        // current cap, else the template ceiling. A bare scalar never resets
        // maxV to the value (that destroyed e.g. Ngân khố 800/1000 → 600/600).
        const cap = nextMax ?? stat.maxV ?? hardMax;
        let clamped = Math.max(min, num);
        if (cap !== undefined && clamped > cap) {
          warnings.push(`Stat "${rawKey}" clamped from ${num} to ${cap}.`);
          clamped = cap;
        }
        stat.v = clamped;
        if (nextMax !== undefined) stat.maxV = nextMax;
      } else {
        let clamped = num;
        if (tpl?.min !== undefined && clamped < tpl.min) clamped = tpl.min;
        if (tpl?.max !== undefined && clamped > tpl.max) clamped = tpl.max;
        if (clamped !== num) warnings.push(`Stat "${rawKey}" clamped from ${num} to ${clamped}.`);
        stat.v = clamped;
      }
      appliedKeys.push(dotted);
    } else if (stat.t === 'enum') {
      const value = String(isPoolValueObject(aiValue) ? aiValue.value : aiValue);
      if (tpl?.options && tpl.options.length > 0 && !tpl.options.includes(value)) {
        warnings.push(`Stat "${rawKey}" value "${value}" is not one of: ${tpl.options.join(', ')} — kept the current value.`);
        continue;
      }
      stat.v = value;
      appliedKeys.push(dotted);
    } else {
      stat.v = String(isPoolValueObject(aiValue) ? aiValue.value : aiValue);
      appliedKeys.push(dotted);
    }
  }
  return { warnings, appliedKeys };
}
