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

/**
 * Build a character's dynamicStats from client-provided values (character
 * creation / AI suggestions), validating each against the world's
 * resourceTemplates. Starts from the template defaults, then overlays any
 * provided values (top-level and nested object children). When `input` is empty
 * or omitted, behaves exactly like `initializeDynamicStats`.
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
  const base: IDynamicStat[] =
    !templates || !Array.isArray(templates) || templates.length === 0
      ? DEFAULT_CHARACTER_STATS.map((s) => ({ ...s }))
      : templates.map(initStatFromTemplate);

  if (!Array.isArray(input) || input.length === 0) return base;

  const templatesByKey = new Map<string, IResourceTemplateDocument>();
  for (const t of templates ?? []) templatesByKey.set(t.key, t);

  for (const incoming of input) {
    applyInputStat(base, templatesByKey.get(incoming?.k ?? ''), incoming);
  }

  return base;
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
 * Update a single dynamic stat for a character.
 * Validates values against the world's resourceTemplates before saving.
 * Unknown stat keys are allowed for custom stats.
 * For pool type, accepts optional maxV parameter to update the max value.
 * Supports nested key paths (e.g., "equipment.weapon") for object type stats.
 */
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
    // Unknown key (typo, or a stat this legacy character never received):
    // previously the array-filter update matched nothing and still reported
    // success. Surface it instead.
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

  // Build update: always set v, optionally set maxV for pool type
  const $set: Record<string, unknown> = { 'dynamicStats.$[elem].v': value };
  if (maxV !== undefined && template?.type === 'pool') {
    $set['dynamicStats.$[elem].maxV'] = maxV;
  }

  // Update the specific dynamicStats entry using arrayFilters
  const result = await Character.findOneAndUpdate(
    { _id: characterId },
    { $set },
    { arrayFilters: [{ 'elem.k': topLevelKey }], returnDocument: 'after' }
  );

  if (!result) {
    throw new Error('Failed to update stat');
  }
}
