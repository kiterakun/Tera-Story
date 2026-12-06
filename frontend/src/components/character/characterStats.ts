import type { DynamicStat, ResourceTemplate } from '../../types/entities';

/**
 * Pure helpers for a character's editable starting stats. Mirrors the backend
 * default-initialisation (characterService.initStatFromTemplate) so the preview
 * matches what will be persisted:
 *   - object  → v:''      + recursive children
 *   - pool    → v = maxV  = defaultValue ?? max ?? 0
 *   - enum    → defaultValue ?? options[0] ?? ''
 *   - text    → defaultValue ?? ''
 *   - number/progress → defaultValue ?? 0
 *
 * Values are validated by the backend against the world's resourceTemplates on
 * create; out-of-range numbers surface as a 400 error.
 */
function initStatFromTemplate(tpl: ResourceTemplate): DynamicStat {
  if (tpl.type === 'object') {
    return {
      k: tpl.key,
      v: '',
      t: tpl.type,
      children: (tpl.children ?? []).map(initStatFromTemplate),
    };
  }

  let defaultVal: string | number;
  if (tpl.defaultValue !== undefined && tpl.defaultValue !== null) {
    defaultVal = tpl.defaultValue;
  } else if (tpl.type === 'enum' && tpl.options && tpl.options.length > 0) {
    defaultVal = tpl.options[0] ?? '';
  } else if (tpl.type === 'text') {
    defaultVal = '';
  } else {
    defaultVal = 0;
  }

  if (tpl.type === 'pool') {
    const poolVal = typeof defaultVal === 'number' ? defaultVal : (tpl.max ?? 0);
    return { k: tpl.key, v: poolVal, t: tpl.type, maxV: poolVal };
  }

  return { k: tpl.key, v: defaultVal, t: tpl.type };
}

/** Fresh default stats for a set of resource templates. */
export function buildDefaultStats(templates: ResourceTemplate[]): DynamicStat[] {
  return templates.map(initStatFromTemplate);
}

type SuggestedStat = {
  k: string;
  v?: string | number;
  t?: string;
  maxV?: number;
  children?: unknown[];
};

/** Merge AI-suggested values onto the template defaults (nested for object). */
export function mergeSuggestedStats(
  templates: ResourceTemplate[],
  suggested: SuggestedStat[],
): DynamicStat[] {
  const base = buildDefaultStats(templates);
  const byKey = new Map(templates.map((t) => [t.key, t]));

  const overlay = (stat: DynamicStat, tpl: ResourceTemplate | undefined, s: SuggestedStat): void => {
    if (tpl?.type === 'object' || stat.t === 'object') {
      if (!Array.isArray(s.children)) return;
      const childTpls = tpl?.children ?? [];
      const childStats = stat.children ?? [];
      for (const childIn of s.children as SuggestedStat[]) {
        const idx = childStats.findIndex((c) => c.k === childIn.k);
        if (idx < 0) continue;
        overlay(childStats[idx]!, childTpls.find((c) => c.key === childIn.k), childIn);
      }
      return;
    }

    if (stat.t === 'pool') {
      if (s.maxV !== undefined) stat.maxV = s.maxV;
      if (typeof s.v === 'number') {
        stat.v = stat.maxV !== undefined && s.v > stat.maxV ? stat.maxV : s.v;
      }
    } else if (s.v !== undefined) {
      stat.v = s.v;
    }
  };

  for (const s of suggested) {
    const idx = base.findIndex((b) => b.k === s.k);
    if (idx < 0) continue;
    overlay(base[idx]!, byKey.get(s.k), s);
  }

  return base;
}