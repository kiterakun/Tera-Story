import { Character } from '../models/Character';
import { Playthrough } from '../models/Playthrough';
import { World } from '../models/World';
import type { IResourceTemplateDocument } from '../models/World';
import { IDynamicStat } from '../types/character.types';
import { DEFAULT_CHARACTER_STATS } from '../utils/entityStats';

/**
 * Recursively initialize a single dynamic stat from a resource template.
 */
function initStatFromTemplate(tpl: IResourceTemplateDocument): IDynamicStat {
  // For object type, recursively initialize children
  if (tpl.type === 'object') {
    const children = (tpl.children || []).map(initStatFromTemplate);
    return {
      k: tpl.key,
      v: '',
      t: tpl.type,
      children,
    };
  }

  let defaultVal: string | number | boolean;
  if (tpl.defaultValue !== undefined && tpl.defaultValue !== null) {
    defaultVal = tpl.defaultValue as string | number | boolean;
  } else if (tpl.type === 'enum' && tpl.options && tpl.options.length > 0) {
    defaultVal = tpl.options[0] || '';
  } else if (tpl.type === 'text') {
    defaultVal = '';
  } else {
    defaultVal = 0;
  }

  // For pool type, set maxV from defaultValue or max
  if (tpl.type === 'pool') {
    const poolVal = typeof defaultVal === 'number' ? defaultVal : (tpl.max ?? 0);
    return {
      k: tpl.key,
      v: poolVal,
      t: tpl.type,
      maxV: poolVal,
    };
  }

  return {
    k: tpl.key,
    v: defaultVal,
    t: tpl.type,
  };
}

/**
 * Initialize dynamicStats from world resourceTemplates.
 * Each template becomes { k: template.key, v: template.defaultValue ?? 0, t: template.type }.
 * For 'pool' type: v and maxV are both set from defaultValue (or max).
 * For 'object' type: recursively initializes children.
 */
export async function initializeDynamicStats(
  worldId: string
): Promise<IDynamicStat[]> {
  const world = await World.findById(worldId).lean();

  if (!world) {
    throw new Error('World not found');
  }

  const templates = world.resourceTemplates;

  if (!templates || !Array.isArray(templates) || templates.length === 0) {
    // No world templates — fall back to a complete default stat block so
    // generated characters are never persisted without stats.
    return DEFAULT_CHARACTER_STATS.map((s) => ({ ...s }));
  }

  return templates.map(initStatFromTemplate);
}

/** A client-supplied stat value (mirrors the shape of IDynamicStat). */
export interface InputStat {
  k: string;
  v?: string | number | boolean;
  t?: string;
  maxV?: number;
  children?: InputStat[];
}

/**
 * Overlay a single client-supplied value onto the base stat block, validating
 * against the matching resource template (range/options/type). Unknown keys and
 * object children without a matching template are ignored. Mutates `stats`.
 */
function applyInputStat(
  stats: IDynamicStat[],
  template: IResourceTemplateDocument | undefined,
  incoming: InputStat,
): void {
  if (!incoming || typeof incoming.k !== 'string') return;
  const stat = stats.find((s) => s.k === incoming.k);
  if (!stat) return; // unknown key — keep the template default

  if (stat.t === 'object') {
    const childInputs = Array.isArray(incoming.children) ? incoming.children : [];
    const childTemplates = template?.children ?? [];
    for (const childIn of childInputs) {
      if (!childIn || typeof childIn.k !== 'string') continue;
      applyInputStat(
        stat.children ?? [],
        childTemplates.find((c) => c.key === childIn.k),
        childIn,
      );
    }
    return;
  }

  const value = incoming.v;
  if (value === undefined) return;

  if (template) {
    validateStatValue(template, incoming.k, value, incoming.maxV);
  }

  if (stat.t === 'pool') {
    const nextMax = incoming.maxV ?? stat.maxV;
    if (typeof value === 'number') {
      stat.v = nextMax !== undefined && value > nextMax ? nextMax : value;
    }
    if (incoming.maxV !== undefined) stat.maxV = incoming.maxV;
    return;
  }

  stat.v = value;
}

/** Collect the dot-paths actually present in a client-supplied stat block. */
function collectProvidedStatPaths(
  input: InputStat[],
  prefix = '',
  out = new Set<string>(),
): Set<string> {
  for (const stat of input) {
    if (!stat || typeof stat.k !== 'string' || !stat.k.trim()) continue;
    const path = prefix ? `${prefix}.${stat.k}` : stat.k;
    out.add(path);
    if (Array.isArray(stat.children)) {
      collectProvidedStatPaths(stat.children, path, out);
    }
  }
  return out;
}

/** Collect every required leaf/object dot-path defined by a template tree. */
function collectTemplateStatPaths(
  templates: IResourceTemplateDocument[],
  prefix = '',
  out: string[] = [],
): string[] {
  for (const tpl of templates) {
    const path = prefix ? `${prefix}.${tpl.key}` : tpl.key;
    out.push(path);
    if (tpl.type === 'object' && tpl.children?.length) {
      collectTemplateStatPaths(tpl.children, path, out);
    }
  }
  return out;
}

/**
 * Build a character's dynamicStats from client-provided values (character
 * creation / AI suggestions), validating each against the world's
 * resourceTemplates. Starts from the template defaults, then overlays any
 * provided values (top-level and nested object children). When `input` is empty
 * or omitted, behaves exactly like `initializeDynamicStats`.
 *
 * STRICT (protagonist path): when a non-empty input is supplied, it must
 * explicitly contain every template stat/child path. The supplied values may
 * legitimately equal their template defaults — presence, not difference from
 * a default, is what makes the protagonist's starting block complete.
 * Passing no input at all remains the explicit "accept all defaults" path.
 */
export async function buildDynamicStatsFromInput(
  worldId: string,
  input?: InputStat[] | null,
): Promise<IDynamicStat[]> {
  const world = await World.findById(worldId).lean();

  if (!world) {
    throw new Error('World not found');
  }

  const templates = world.resourceTemplates;
  const hasTemplates = Array.isArray(templates) && templates.length > 0;
  const base: IDynamicStat[] = !hasTemplates
    ? DEFAULT_CHARACTER_STATS.map((s) => ({ ...s }))
    : (templates as IResourceTemplateDocument[]).map(initStatFromTemplate);

  if (!Array.isArray(input) || input.length === 0) return base;

  const templatesByKey = new Map<string, IResourceTemplateDocument>();
  for (const t of templates ?? []) templatesByKey.set(t.key, t);

  for (const incoming of input) {
    applyInputStat(base, templatesByKey.get(incoming?.k ?? ''), incoming);
  }

  if (hasTemplates) {
    const providedPaths = collectProvidedStatPaths(input);
    const missing = collectTemplateStatPaths(templates as IResourceTemplateDocument[])
      .filter((path) => !providedPaths.has(path));
    if (missing.length > 0) {
      throw new Error(
        `Missing required protagonist stats: ${missing.join(', ')}. ` +
          'Every stat from the world templates must be present in the starting stats; values may equal their template defaults.',
      );
    }
  }

  return base;
}

/**
 * REST-path subset builder for manually created NPCs: keep only the stats the
 * client actually supplied (validated against the templates, unknown keys
 * dropped, pools clamped to the hard ceiling), with no strict completeness
 * requirement and no default fill-in. `buildDynamicStatsFromInput` remains the
 * protagonist path. Accepts the same InputStat[] shape as the create form.
 */
export async function buildSubsetStatsFromInput(
  worldId: string,
  input: InputStat[],
): Promise<IDynamicStat[]> {
  const world = await World.findById(worldId).lean();
  if (!world) {
    throw new Error('World not found');
  }

  const templates = (world.resourceTemplates ?? []) as IResourceTemplateDocument[];
  const record: Record<string, unknown> = {};

  const collect = (items: InputStat[], prefix: string): void => {
    for (const stat of items) {
      if (!stat || typeof stat.k !== 'string' || !stat.k.trim()) continue;
      const path = prefix ? `${prefix}.${stat.k}` : stat.k;
      if (stat.t === 'object' || Array.isArray(stat.children)) {
        collect(Array.isArray(stat.children) ? stat.children : [], path);
      } else if (stat.v !== undefined) {
        record[path] = stat.t === 'pool' && stat.maxV !== undefined
          ? { value: stat.v, maxV: stat.maxV }
          : stat.v;
      }
    }
  };
  collect(input, '');

  const { stats } = buildSubsetStatsFromRecord(templates, record);
  return stats;
}

/**
 * Build a SUBSET stat block for AI-created NPCs/organizations: only the keys
 * the AI actually supplied (dot-paths for object children, plain scalars or
 * `{value, maxV}` for pools) are persisted. Nothing is filled with template
 * defaults — an NPC that needs only `Sinh lực` and a title carries exactly
 * those. Unknown keys, wrong types and out-of-enum values are dropped with a
 * warning each; the rest is clamped to the template hard ceilings.
 */
export function buildSubsetStatsFromRecord(
  templates: IResourceTemplateDocument[] | undefined,
  aiStats: Record<string, unknown> | null | undefined,
): { stats: IDynamicStat[]; warnings: string[] } {
  const result: IDynamicStat[] = [];
  const warnings: string[] = [];
  if (!aiStats || typeof aiStats !== 'object') return { stats: result, warnings };

  // Walk/create the object-stat chain, returning the leaf holder plus the
  // newly created stats along the path (so a dropped value can remove them).
  const ensureHolder = (parts: string[]): { holder: IDynamicStat; created: Array<{ parent: IDynamicStat[]; stat: IDynamicStat }> } | null => {
    let currentTpls = templates ?? [];
    let currentStats = result;
    let holder: IDynamicStat | null = null;
    const created: Array<{ parent: IDynamicStat[]; stat: IDynamicStat }> = [];
    for (const part of parts) {
      const tpl = currentTpls.find((t) => t.key === part);
      if (!tpl) return null;
      let stat = currentStats.find((s) => s.k === part);
      if (!stat) {
        stat = { k: tpl.key, v: '', t: tpl.type, ...(tpl.type === 'object' ? { children: [] as IDynamicStat[] } : {}) };
        currentStats.push(stat);
        created.push({ parent: currentStats, stat });
      }
      holder = stat;
      currentTpls = tpl.children ?? [];
      currentStats = stat.children ?? [];
    }
    return holder ? { holder, created } : null;
  };

  for (const [rawKey, rawValue] of Object.entries(aiStats)) {
    const parts = rawKey.split('.').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) continue;
    const dotted = parts.join('.');
    const ensured = ensureHolder(parts);
    if (!ensured) {
      warnings.push(`Unknown stat key "${rawKey}" ignored.`);
      continue;
    }
    const { holder, created } = ensured;
    if (holder.t === 'object') {
      warnings.push(`Stat "${rawKey}" is an object — set its children with dot notation (e.g. "${rawKey}.child").`);
      // Roll back holders created just for this rejected key so no empty
      // object branch is persisted.
      for (const { parent, stat } of [...created].reverse()) {
        const idx = parent.indexOf(stat);
        if (idx >= 0) parent.splice(idx, 1);
      }
      continue;
    }
    let tpl: IResourceTemplateDocument | undefined;
    {
      let cur: IResourceTemplateDocument[] | undefined = templates;
      for (const part of parts) {
        tpl = cur?.find((t) => t.key === part);
        if (!tpl) break;
        cur = tpl.children;
      }
    }
    const cleaned = normalizeSubsetValue(holder, tpl, rawValue, dotted, warnings);
    if (cleaned === undefined) {
      // The value was dropped (bad enum/number): remove the leaf holder just
      // created for it, otherwise an empty stat (`v:''`) persists — and a
      // health pool would later read as HP 0. Object parents left empty by
      // the removal are pruned below.
      for (const { parent, stat } of [...created].reverse()) {
        const idx = parent.indexOf(stat);
        if (idx >= 0) parent.splice(idx, 1);
      }
      continue;
    }
    holder.v = cleaned.v;
    if (cleaned.maxV !== undefined) holder.maxV = cleaned.maxV;
  }

  // Prune object holders that ended up with no children (AI named the group
  // but supplied no usable child).
  const prune = (arr: IDynamicStat[]): IDynamicStat[] =>
    arr.filter((s) => s.t !== 'object' || (pruneChildren(s), (s.children ?? []).length > 0));
  const pruneChildren = (s: IDynamicStat): void => {
    if (s.children) s.children = prune(s.children);
  };
  return { stats: prune(result), warnings };
}

function normalizeSubsetValue(
  holder: IDynamicStat,
  tpl: IResourceTemplateDocument | undefined,
  rawValue: unknown,
  dotted: string,
  warnings: string[],
): { v: string | number | boolean; maxV?: number } | undefined {
  const poolObj =
    typeof rawValue === 'object' && rawValue !== null && 'value' in (rawValue as Record<string, unknown>)
      ? (rawValue as { value: unknown; maxV?: unknown })
      : null;
  const scalar: unknown = poolObj ? poolObj.value : rawValue;

  if (holder.t === 'enum') {
    const value = String(scalar);
    if (tpl?.options && tpl.options.length > 0 && !tpl.options.includes(value)) {
      warnings.push(`Stat "${dotted}" value "${value}" is not one of: ${tpl.options.join(', ')} — dropped.`);
      return undefined;
    }
    return { v: value };
  }

  if (holder.t === 'number' || holder.t === 'progress' || holder.t === 'pool') {
    const num = typeof scalar === 'string' ? Number(scalar) : scalar;
    if (typeof num !== 'number' || Number.isNaN(num)) {
      warnings.push(`Stat "${dotted}" needs a numeric value — dropped.`);
      return undefined;
    }
    if (holder.t === 'progress') {
      const clamped = Math.min(100, Math.max(0, num));
      if (clamped !== num) warnings.push(`Stat "${dotted}" clamped from ${num} to ${clamped}.`);
      return { v: clamped };
    }
    if (holder.t === 'pool') {
      const hardMax = tpl?.max;
      const min = tpl?.min ?? 0;
      let nextMax = poolObj && typeof poolObj.maxV === 'number' ? poolObj.maxV : undefined;
      if (poolObj && poolObj.maxV !== undefined && nextMax === undefined) {
        warnings.push(`Stat "${dotted}" maxV must be a number — using the value itself as the cap.`);
      }
      if (nextMax !== undefined) {
        if (hardMax !== undefined && nextMax > hardMax) {
          warnings.push(`Stat "${dotted}" maxV clamped from ${nextMax} to the template ceiling ${hardMax}.`);
          nextMax = hardMax;
        }
        if (nextMax < min) {
          warnings.push(`Stat "${dotted}" maxV raised from ${nextMax} to the template minimum ${min}.`);
          nextMax = min;
        }
      }
      let clamped = Math.max(min, num);
      const cap = nextMax ?? hardMax;
      if (cap !== undefined && clamped > cap) {
        warnings.push(`Stat "${dotted}" clamped from ${num} to ${cap}.`);
        clamped = cap;
      }
      // Fresh subset entity: bare number means full strength (v = maxV).
      return { v: clamped, maxV: nextMax ?? clamped };
    }
    let clamped = num;
    if (tpl?.min !== undefined && clamped < tpl.min) clamped = tpl.min;
    if (tpl?.max !== undefined && clamped > tpl.max) clamped = tpl.max;
    if (clamped !== num) warnings.push(`Stat "${dotted}" clamped from ${num} to ${clamped}.`);
    return { v: clamped };
  }

  // text and anything else: stringify.
  return { v: String(scalar) };
}

function validateStatValue(
  template: IResourceTemplateDocument,
  key: string,
  value: unknown,
  maxV?: number
): void {
  if (template.type === 'object') {
    // Object type doesn't have a direct value to validate — children are validated separately
    return;
  }

  if (template.type === 'enum') {
    if (typeof value !== 'string') {
      throw new Error(`Stat "${key}" requires a string enum value`);
    }
    if (!template.options?.includes(value)) {
      throw new Error(`Stat "${key}" must be one of: ${(template.options || []).join(', ')}`);
    }
    return;
  }

  if (template.type === 'number') {
    if (typeof value !== 'number') {
      throw new Error(`Stat "${key}" requires a number value`);
    }
    if (template.min !== undefined && value < template.min) {
      throw new Error(`Value ${value} is below minimum ${template.min}`);
    }
    if (template.max !== undefined && value > template.max) {
      throw new Error(`Value ${value} is above maximum ${template.max}`);
    }
    return;
  }

  if (template.type === 'progress') {
    if (typeof value !== 'number') {
      throw new Error(`Stat "${key}" requires a number value`);
    }
    if (value < 0 || value > 100) {
      throw new Error(`Progress stat "${key}" must be between 0 and 100`);
    }
    return;
  }

  if (template.type === 'pool') {
    if (typeof value !== 'number') {
      throw new Error(`Stat "${key}" requires a number value for pool type`);
    }
    const hardMax = template.max ?? 999;
    const min = template.min ?? 0;
    if (value < min) {
      throw new Error(`Value ${value} is below minimum ${min}`);
    }
    if (value > hardMax) {
      throw new Error(`Value ${value} is above hard max ${hardMax}`);
    }
    if (maxV !== undefined) {
      if (typeof maxV !== 'number') {
        throw new Error(`maxV for stat "${key}" must be a number`);
      }
      if (maxV < min || maxV > hardMax) {
        throw new Error(`maxV ${maxV} is out of range [${min}, ${hardMax}]`);
      }
    }
  }
}

/**
 * Resolve a nested stat by dot-notation path (e.g., "equipment.weapon").
 * Returns the stat and its parent array, or undefined if not found.
 */
function resolveNestedStat(
  stats: IDynamicStat[],
  keyPath: string
): { stat: IDynamicStat; parent: IDynamicStat[] } | undefined {
  const parts = keyPath.split('.');
  let current = stats;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const stat = current.find((s) => s.k === part);

    if (!stat) return undefined;

    if (i === parts.length - 1) {
      return { stat, parent: current };
    }

    // Must be an object type to have children
    if (stat.t !== 'object' || !stat.children) return undefined;
    current = stat.children;
  }

  return undefined;
}

/** Resolve the resource template at a dot-notation path (object children). */
function resolveTemplateByPath(
  templates: IResourceTemplateDocument[] | undefined,
  keyPath: string
): IResourceTemplateDocument | undefined {
  let current: IResourceTemplateDocument[] | undefined = templates;
  let found: IResourceTemplateDocument | undefined;
  for (const part of keyPath.split('.')) {
    found = current?.find((t) => t.key === part);
    if (!found) return undefined;
    current = found.children;
  }
  return found;
}

/**
 * Backfill a template stat (by dot-path) onto a sheet that does not carry it
 * yet — NPC subset sheets, or stats added to the world templates after the
 * character was created. Object parents are created on the way. Returns true
 * when the stat now exists on the sheet.
 */
function backfillTemplateStat(
  stats: IDynamicStat[],
  templates: IResourceTemplateDocument[] | undefined,
  keyPath: string,
): boolean {
  const parts = keyPath.split('.').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return false;

  let currentStats = stats;
  let currentTpls: IResourceTemplateDocument[] | undefined = templates;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] as string;
    const tpl = currentTpls?.find((t) => t.key === part);
    if (!tpl) {
      // No template for this path: backfill is only sanctioned for real
      // template stats, so a typo'd key stays an error for the caller.
      return false;
    }
    let stat = currentStats.find((s) => s.k === part);
    if (!stat) {
      stat = initStatFromTemplate(tpl);
      currentStats.push(stat);
    }
    if (i === parts.length - 1) return true;
    if (stat.t !== 'object') return false;
    stat.children = stat.children ?? [];
    currentStats = stat.children;
    currentTpls = tpl.children;
  }
  return false;
}
export async function updateStat(
  characterId: string,
  key: string,
  value: unknown,
  userId: string,
  playthroughId?: string,
  maxV?: number
): Promise<void> {
  const character = await Character.findById(characterId);

  if (!character) {
    throw new Error('Character not found');
  }

  if (character.userId.toString() !== userId) {
    throw new Error('Unauthorized');
  }

  let worldId = character.worldId;

  if (playthroughId) {
    const playthrough = await Playthrough.findById(playthroughId).select('worldId').lean();
    if (!playthrough) {
      throw new Error('Playthrough not found');
    }
    worldId = playthrough.worldId;
  }

  const world = await World.findById(worldId).lean();

  if (!world) {
    throw new Error('World not found');
  }

  // Backfill sanctioned template stats the sheet does not carry yet (NPC
  // subset sheets, or template stats added after creation). A key matching no
  // template stays an error below. The backfilled array is re-read from the
  // (possibly mutated) document so both branches below resolve against it.
  backfillTemplateStat(character.dynamicStats, world.resourceTemplates, key);
  character.markModified('dynamicStats');

  // Handle nested key paths for object type stats
  const isNested = key.includes('.');
  if (isNested) {
    const nested = resolveNestedStat(character.dynamicStats, key);
    if (!nested) {
      // Previously this fell through to the top-level branch and overwrote
      // the OBJECT stat's own value with the leaf value — silent corruption.
      throw new Error(
        `Stat path "${key}" was not found on this character. Available top-level stats: ${character.dynamicStats.map((s) => s.k).join(', ') || '(none)'}.`,
      );
    }
    // Validate against the child template when one exists (range/options/
    // pool bounds) — nested stats previously accepted anything.
    const childTemplate = resolveTemplateByPath(world.resourceTemplates, key);
    let nextValue = value as string | number | boolean;
    if (
      nested.stat.t === 'pool' &&
      typeof nextValue === 'number' &&
      Number.isFinite(nextValue)
    ) {
      const effectiveMax = maxV ?? nested.stat.maxV;
      if (effectiveMax !== undefined && nextValue > effectiveMax) nextValue = effectiveMax;
      if (nextValue < 0) nextValue = 0;
    }
    if (childTemplate) {
      validateStatValue(childTemplate, key, nextValue, maxV);
    }
    nested.stat.v = nextValue;
    if (maxV !== undefined && nested.stat.t === 'pool') {
      nested.stat.maxV = maxV;
    }
    character.markModified('dynamicStats');
    await character.save();
    return;
  }

  const topLevelKey = key;
  const existingStat = character.dynamicStats.find((s) => s.k === topLevelKey);
  if (!existingStat) {
    // Unknown key (typo, or a stat this character never received and that is
    // not a world template stat either): previously the array-filter update
    // matched nothing and still reported success. Surface it instead.
    throw new Error(
      `Stat "${key}" does not exist on this character. Available stats: ${character.dynamicStats.map((s) => s.k).join(', ') || '(none)'}.`,
    );
  }
  const template = world.resourceTemplates?.find((t) => t.key === topLevelKey);

  // Pool clamp against the CURRENT cap (maxV param wins, else the stat's own
  // maxV) before validation — value must never exceed the character's maxV.
  let effectiveValue = value;
  if (existingStat.t === 'pool' && typeof effectiveValue === 'number' && Number.isFinite(effectiveValue)) {
    const numValue: number = effectiveValue;
    const effectiveMax = maxV ?? existingStat.maxV;
    let clamped = numValue;
    if (effectiveMax !== undefined && clamped > effectiveMax) clamped = effectiveMax;
    if (clamped < 0) clamped = 0;
    effectiveValue = clamped;
  }

  if (template) {
    validateStatValue(template, key, effectiveValue, maxV);
  }
  value = effectiveValue;

  // Persist through the loaded document (not a bare array-filter update) so a
  // backfilled stat — absent from the persisted sheet until now — is written
  // in the same operation.
  existingStat.v = value as string | number | boolean;
  if (maxV !== undefined && existingStat.t === 'pool') existingStat.maxV = maxV;
  character.markModified('dynamicStats');
  await character.save();
}
