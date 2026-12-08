import { MapNode, tierLevel, type MapTierType } from '../models/MapNode';
import { World, MAP_SCALE_TIERS, type WorldMapScale } from '../models/World';
import { AppError } from '../utils/AppError';
import { clampPoint } from '../services/story/mapGeometry';
import { areaUnitToKm2 } from '../services/story/movementGraph';
import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
import { extractJson } from '../utils/jsonExtractor';
import type { MapDraft, MapDraftNode } from './mapDraftAgent';

// ── Multiverse map (MapNode) ────────────────────────────────────────────────

/** Mandatory metric keys per tier — fixed, system-defined (agents supply values, never invent keys). */
export const MANDATORY_KEYS: Record<MapTierType, string[]> = {
  multiverse: [],
  world: [],
  planet: ['climate', 'environment', 'dangerLevel', 'population'],
  'super-continent': ['climate', 'environment', 'dangerLevel', 'population'],
  region: ['terrainType', 'dangerLevel', 'resources', 'controllingFaction'],
  location: ['type', 'population', 'defense', 'leader'],
};

/** Tiers whose area is unbounded — they never carry `area`/`areaUnit`. */
export const UNBOUNDED_TIERS: ReadonlySet<MapTierType> = new Set(['multiverse', 'world']);

/** The top tier (root) for a world scale. `mapScale` is required on every world. */
export function topTierForScale(scale: WorldMapScale): MapTierType {
  return MAP_SCALE_TIERS[scale][0] as MapTierType;
}

/** Mandatory defaults per tier (seed/internal fallback shape — agents must supply real values). */
export function defaultMandatory(tierType: MapTierType): Record<string, unknown> {
  switch (tierType) {
    case 'multiverse':
      return {};
    case 'world':
      return {};
    case 'planet':
      return { climate: '', environment: '', dangerLevel: 1, population: 0 };
    case 'super-continent':
      return { climate: '', environment: '', dangerLevel: 1, population: 0 };
    case 'region':
      return { terrainType: '', dangerLevel: 1, resources: [], controllingFaction: '' };
    case 'location':
      return { type: '', population: 0, defense: 0, leader: '' };
    default:
      return {};
  }
}

/** Default area unit per tier (smallest unit is km² at location level). */
export function defaultAreaUnit(tierType: MapTierType): string {
  switch (tierType) {
    case 'location':
      return 'km²';
    case 'region':
      return 'triệu km²';
    case 'super-continent':
      return 'tỷ km²';
    case 'planet':
      return 'tỷ km²';
    case 'world':
      return 'tỷ km²';
    case 'multiverse':
      return 'năm ánh sáng';
    default:
      return 'km²';
  }
}

/**
 * Normalise a dynamic-stat key to a human-readable label: trim, snake/kebab
 * separators become spaces, whitespace collapses, first letter upper-cased
 * (e.g. "kỷ_nguyên" → "Kỷ nguyên", "mức_đe_dọa" → "Mức đe dọa").
 */
export function normalizeStatKey(key: string): string {
  const cleaned = String(key ?? '').trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1);
}

type DynamicStatInput = { k: string; v: string | number | boolean; t: string; maxV?: number };

/** Normalise dynamic-stat keys to readable labels; drops stats with an empty key. */
export function normalizeDynamicStats<T extends DynamicStatInput>(stats: T[] | undefined): T[] {
  if (!Array.isArray(stats)) return [];
  const out: T[] = [];
  for (const s of stats) {
    const k = normalizeStatKey(s.k);
    if (!k) continue;
    out.push({ ...s, k });
  }
  return out;
}

const DYNAMIC_STAT_TYPES = new Set(['number', 'text', 'progress', 'enum', 'pool', 'object']);
/** Cap on custom stats per node — enough for grounded detail, stops stat dumps. */
const MAX_DYNAMIC_STATS = 8;

/**
 * Validate + normalise node dynamic stats: known type only, numeric stats
 * coerced to finite numbers, pool maxV respected (value clamped to it).
 * Throws AppError with a fixable message on invalid input.
 */
export function validateDynamicStats(stats: DynamicStatInput[] | undefined): DynamicStatInput[] {
  const normalized = normalizeDynamicStats(stats ?? []);
  if (normalized.length > MAX_DYNAMIC_STATS) {
    throw new AppError(`A map node may carry at most ${MAX_DYNAMIC_STATS} custom stats (got ${normalized.length}). Keep the most meaningful ones.`, 400);
  }
  const seen = new Set<string>();
  const out: DynamicStatInput[] = [];
  for (const s of normalized) {
    if (!DYNAMIC_STAT_TYPES.has(s.t)) {
      throw new AppError(`Custom stat "${s.k}" has invalid type "${s.t}" — use number, text, progress, enum or pool.`, 400);
    }
    if (seen.has(s.k)) continue;
    seen.add(s.k);
    if (s.t === 'number' || s.t === 'progress' || s.t === 'pool') {
      const num = typeof s.v === 'number' ? s.v : Number(s.v);
      if (!Number.isFinite(num)) {
        throw new AppError(`Custom stat "${s.k}" must be a number.`, 400);
      }
      s.v = num;
    }
    if (s.maxV !== undefined) {
      const maxV = typeof s.maxV === 'number' ? s.maxV : Number(s.maxV);
      if (!Number.isFinite(maxV) || maxV < 0) {
        throw new AppError(`Custom stat "${s.k}" has invalid maxV — must be a finite number >= 0.`, 400);
      }
      s.maxV = maxV;
      if (typeof s.v === 'number' && s.v > maxV) s.v = maxV;
    }
    out.push(s);
  }
  return out;
}

const NUMERIC_MANDATORY_KEYS = new Set(['dangerLevel', 'population', 'defense']);
/** String mandatory keys that may legitimately be empty (uninhabited places have no leader). */
const ALLOW_EMPTY_MANDATORY_KEYS = new Set(['leader']);

/**
 * Validate + pick the mandatory metrics for a tier. Every fixed key must be
 * present with a correctly-typed, meaningful value — empty-string defaults
 * are rejected so callers (writer tool, map customiser, AI draft) must supply
 * real values instead of silently falling back.
 */
export function validateMandatory(tierType: MapTierType, mandatory: Record<string, unknown> | undefined): Record<string, unknown> {
  const keys = MANDATORY_KEYS[tierType];
  if (keys.length === 0) return {};
  if (!mandatory || typeof mandatory !== 'object') {
    throw new AppError(
      `A ${tierType} node requires mandatory metrics (${keys.join(', ')}). Provide meaningful values for every key.`,
      400,
    );
  }
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const raw = mandatory[key];
    if (raw === undefined || raw === null) {
      throw new AppError(`A ${tierType} node is missing the mandatory metric "${key}". Provide a meaningful value.`, 400);
    }
    if (key === 'resources') {
      if (!Array.isArray(raw) || raw.some((r) => typeof r !== 'string')) {
        throw new AppError('Mandatory metric "resources" must be an array of strings.', 400);
      }
      out[key] = (raw as string[]).map((r) => r.trim()).filter(Boolean);
      continue;
    }
    if (NUMERIC_MANDATORY_KEYS.has(key)) {
      const num = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(num)) {
        throw new AppError(`Mandatory metric "${key}" must be a number.`, 400);
      }
      if (key === 'dangerLevel' && num < 1) {
        throw new AppError('Mandatory metric "dangerLevel" must be at least 1.', 400);
      }
      if (key === 'dangerLevel' && num > 10) {
        throw new AppError('Mandatory metric "dangerLevel" must be at most 10.', 400);
      }
      if (key !== 'dangerLevel' && num < 0) {
        throw new AppError(`Mandatory metric "${key}" must be non-negative.`, 400);
      }
      out[key] = num;
      continue;
    }
    if (typeof raw !== 'string') {
      throw new AppError(`Mandatory metric "${key}" must be a string.`, 400);
    }
    const value = raw.trim();
    if (!value && !ALLOW_EMPTY_MANDATORY_KEYS.has(key)) {
      throw new AppError(`Mandatory metric "${key}" must not be empty. Provide a meaningful value.`, 400);
    }
    out[key] = value;
  }
  return out;
}

export interface UpsertNodeInput {
  id?: string;
  parentId?: string | null;
  tierType: MapTierType;
  name: string;
  description?: string;
  area?: number;
  areaUnit?: string;
  pos?: { x: number; y: number };
  neighborIds?: string[];
  connectedNodeIds?: string[];
  /** Edges (subset of connectedNodeIds) gated behind a special event / teleport-portal mode. */
  portalEdgeIds?: string[];
  status?: 'undiscovered' | 'known' | 'visited' | 'cleared' | 'traveling';
  mandatory?: Record<string, unknown>;
  dynamicStats?: Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>;
  /** Recursively create child nodes (next tier down). Not required to go deep. */
  children?: UpsertNodeInput[];
}

function levelForTier(tierType: MapTierType): number {
  return tierLevel(tierType);
}

async function createNodeTree(
  worldId: string,
  playthroughId: string | null,
  chapterId: string | null,
  input: UpsertNodeInput,
  parentId: string | null,
  parentLevel: number | null,
  topTier: MapTierType,
  topLevel: number,
  created: string[],
  parentAreaKm2: number | null = null,
): Promise<string> {
  const level = levelForTier(input.tierType);
  // World-level maps stop above `location` — locations are playthrough-scoped
  // (spawn + in-story creation), so a shared world skeleton never pins one.
  if (!playthroughId && input.tierType === 'location') {
    throw new AppError(
      'World-level map nodes cannot be `location` tier — locations belong to a playthrough (spawn / in-story creation).',
      400,
    );
  }
  // Barrier: never create above the world top tier, never skip a tier, root must be the top.
  if (level < topLevel) {
    throw new AppError(`Cannot create a ${input.tierType} node above the world top tier (${topTier}).`, 400);
  }
  if (parentLevel === null) {
    if (input.tierType !== topTier) {
      throw new AppError(`A root node must be the top tier (${topTier}).`, 400);
    }
  } else if (level !== parentLevel + 1) {
    throw new AppError(
      `A ${input.tierType} node must be exactly one tier below its parent (expected level ${parentLevel + 1}, got ${level}).`,
      400,
    );
  }
  const mandatory = validateMandatory(input.tierType, input.mandatory);
  const unbounded = UNBOUNDED_TIERS.has(input.tierType);
  const nodeAreaKm2 =
    !unbounded && typeof input.area === 'number' && input.area > 0
      ? areaUnitToKm2(input.area, input.areaUnit || defaultAreaUnit(input.tierType))
      : null;
  // Scale discipline (hard invariant): a child territory can never be as
  // large as its parent when both areas are known.
  if (parentAreaKm2 !== null && nodeAreaKm2 !== null && nodeAreaKm2 >= parentAreaKm2) {
    throw new AppError(
      `Node "${input.name}" (${input.tierType}) has an area at least as large as its parent — a child place must be strictly smaller than its parent. Shrink its area estimate to its own territory scale.`,
      400,
    );
  }
  const node = await MapNode.create({
    worldId,
    parentId,
    playthroughId,
    level,
    tierType: input.tierType,
    name: input.name,
    description: input.description ?? '',
    area: unbounded ? undefined : typeof input.area === 'number' && input.area > 0 ? input.area : undefined,
    areaUnit: unbounded ? undefined : input.areaUnit || defaultAreaUnit(input.tierType),
    pos: clampPoint(input.pos),
    neighbors: [],
    connectedNodeIds: input.connectedNodeIds ?? [],
    portalEdgeIds: input.portalEdgeIds ?? [],
    // World-level geography starts undiscovered (the player finds it in play);
    // playthrough-scoped nodes are created because the story reached them.
    status: input.status ?? (playthroughId ? 'known' : 'undiscovered'),
    mandatory,
    dynamicStats: validateDynamicStats(input.dynamicStats),
    createdInChapterId: chapterId,
  });
  const nodeId = node._id.toString();
  created.push(nodeId);

  for (const child of input.children ?? []) {
    const childId = await createNodeTree(
      worldId,
      playthroughId,
      chapterId,
      child,
      node._id.toString(),
      level,
      topTier,
      topLevel,
      created,
      nodeAreaKm2,
    );
    await MapNode.findByIdAndUpdate(node._id, { $addToSet: { connectedNodeIds: childId } });
    await MapNode.findByIdAndUpdate(childId, { $addToSet: { connectedNodeIds: node._id } });
  }
  return nodeId;
}

/**
 * Create (or update) one node and, in a single call, any descendant nodes.
 * Does NOT force depth — callers may stop at any tier. Wires parent/child
 * travel edges and symmetric same-tier neighbours by id.
 *
 * With `collectErrors` (Writer tool), a failing node is rolled back and
 * reported in `errors` instead of throwing mid-batch — the model can then
 * fix and retry. Without it the first failure throws (routes/customizer
 * keep their strict 400 semantics), after rolling back that node's creates.
 */
export async function upsertMapNodes(params: {
  worldId: string;
  playthroughId?: string | null;
  chapterId?: string | null;
  nodes: UpsertNodeInput[];
  collectErrors?: boolean;
}): Promise<{ nodeIds: string[]; errors: Array<{ name: string; error: string }> }> {
  const { worldId, playthroughId = null, chapterId = null, nodes, collectErrors = false } = params;
  const created: string[] = [];
  const errors: Array<{ name: string; error: string }> = [];

  // `mapScale` is required on every world — there is no scale-less fallback.
  const world = await World.findOne({ _id: worldId }).select('mapScale name').lean();
  if (!world) {
    throw new AppError('World not found.', 404);
  }
  const scale = world.mapScale as WorldMapScale;
  if (!scale || !(scale in MAP_SCALE_TIERS)) {
    throw new AppError('World mapScale is required to build map nodes.', 400);
  }
  const topTier = topTierForScale(scale);
  const topLevel = tierLevel(topTier);
  const createdIdByIndex = new Map<number, string>();

  /** A node may be updated only within this call's scope (same world; world-level or this playthrough). */
  const isUpdateInScope = (nodePlaythroughId: unknown): boolean => {
    const owner = nodePlaythroughId ? String(nodePlaythroughId) : null;
    return playthroughId ? owner === null || owner === playthroughId : owner === null;
  };

  for (let inputIndex = 0; inputIndex < nodes.length; inputIndex++) {
    const input = nodes[inputIndex]!;
    const inputCreated: string[] = [];
    try {
      if (input.id) {
        const existing = await MapNode.findById(input.id).lean();
        if (existing) {
          if (existing.worldId.toString() !== worldId || !isUpdateInScope(existing.playthroughId)) {
            throw new AppError(`Map node "${input.name}" (id ${input.id}) is not in this world's editable scope.`, 400);
          }
          if (input.tierType && input.tierType !== existing.tierType) {
            throw new AppError(`Cannot change the tier of map node "${existing.name}" from ${existing.tierType} to ${input.tierType}.`, 400);
          }
          const unbounded = UNBOUNDED_TIERS.has(existing.tierType);
          // Scale invariant on update too: a node's new area may not reach its parent's.
          if (!unbounded && typeof input.area === 'number' && existing.parentId) {
            const parent = await MapNode.findById(existing.parentId).select('area areaUnit').lean();
            if (parent && typeof parent.area === 'number' && parent.area > 0) {
              const parentKm2 = areaUnitToKm2(parent.area, parent.areaUnit);
              const nextKm2 = areaUnitToKm2(input.area, input.areaUnit || existing.areaUnit);
              if (nextKm2 >= parentKm2) {
                throw new AppError(`Map node "${existing.name}" cannot have an area as large as its parent — shrink it to its own territory scale.`, 400);
              }
            }
          }
          let mandatoryUpdate: Record<string, unknown> | undefined;
          if (input.mandatory !== undefined) {
            // Partial mandatory updates merge over the stored values, then the
            // full fixed key set is re-validated.
            mandatoryUpdate = validateMandatory(existing.tierType, {
              ...(existing.mandatory ?? {}),
              ...input.mandatory,
            });
          }
          // dynamicStats merge BY KEY: supplied stats replace same-key entries
          // and append new ones; untouched stats survive (previously the whole
          // array was replaced, wiping stats the chapter did not mention).
          let mergedStats: DynamicStatInput[] | undefined;
          if (input.dynamicStats) {
            const incoming = validateDynamicStats(input.dynamicStats);
            const byKey = new Map<string, DynamicStatInput>();
            for (const s of existing.dynamicStats ?? []) {
              byKey.set(s.k, { k: s.k, v: s.v, t: s.t, ...(s.maxV !== undefined ? { maxV: s.maxV } : {}) });
            }
            for (const s of incoming) byKey.set(s.k, { ...byKey.get(s.k), ...s });
            mergedStats = [...byKey.values()];
          }
          await MapNode.findByIdAndUpdate(input.id, {
            $set: {
              ...(input.name ? { name: input.name } : {}),
              ...(input.description !== undefined ? { description: input.description } : {}),
              ...(unbounded ? {} : typeof input.area === 'number' ? { area: input.area } : {}),
              ...(unbounded ? {} : input.areaUnit ? { areaUnit: input.areaUnit } : {}),
              ...(input.pos ? { pos: clampPoint(input.pos) } : {}),
              ...(input.status ? { status: input.status } : {}),
              ...(input.portalEdgeIds ? { portalEdgeIds: input.portalEdgeIds } : {}),
              ...(mandatoryUpdate ? { mandatory: mandatoryUpdate } : {}),
              ...(mergedStats ? { dynamicStats: mergedStats } : {}),
            },
          });
          created.push(input.id);
          createdIdByIndex.set(inputIndex, input.id);
          // Travel edges supplied on update: wire symmetrically (add-only, so
          // parent/child edges are never dropped by a partial update).
          for (const otherId of input.connectedNodeIds ?? []) {
            if (otherId === input.id) continue;
            await MapNode.findByIdAndUpdate(input.id, { $addToSet: { connectedNodeIds: otherId } });
            await MapNode.findByIdAndUpdate(otherId, { $addToSet: { connectedNodeIds: input.id } });
          }
          continue;
        }
      }
      // Validate parent (exists, same world) and derive its level for the barrier.
      let parentLevel: number | null = null;
      let parentAreaKm2: number | null = null;
      if (input.parentId) {
        const parent = await MapNode.findById(input.parentId).lean();
        if (!parent || parent.worldId.toString() !== worldId) {
          throw new AppError('Parent node not found in this world.', 400);
        }
        parentLevel = parent.level;
        parentAreaKm2 =
          typeof parent.area === 'number' && parent.area > 0
            ? areaUnitToKm2(parent.area, parent.areaUnit)
            : null;
      }
      const id = await createNodeTree(
        worldId,
        playthroughId,
        chapterId,
        input,
        input.parentId ?? null,
        parentLevel,
        topTier,
        topLevel,
        inputCreated,
        parentAreaKm2,
      );
      createdIdByIndex.set(inputIndex, id);
      created.push(...inputCreated);
      // Wire the parent↔child travel edge for nodes created by parentId (the
      // children-recursion path wires its own edges inside createNodeTree).
      // Without this a freshly discovered place stands detached from the
      // movement graph and travelTo it is silently skipped.
      if (input.parentId) {
        await MapNode.findByIdAndUpdate(id, { $addToSet: { connectedNodeIds: input.parentId } });
        await MapNode.findByIdAndUpdate(input.parentId, { $addToSet: { connectedNodeIds: id } });
      }
    } catch (err) {
      // Roll back nodes created by THIS input (a failing child must not leave
      // a half-built tree behind), then either throw or collect the error.
      if (inputCreated.length > 0) {
        await MapNode.updateMany(
          { connectedNodeIds: { $in: inputCreated } },
          { $pull: { connectedNodeIds: { $in: inputCreated } } },
        );
        await MapNode.updateMany(
          { neighbors: { $in: inputCreated } },
          { $pull: { neighbors: { $in: inputCreated } } },
        );
        await MapNode.deleteMany({ _id: { $in: inputCreated } });
      }
      if (!collectErrors) throw err;
      errors.push({
        name: input.name ?? `#${inputIndex + 1}`,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Wire symmetric same-tier neighbours (by id) — for updated nodes via
  // their input id, for newly created nodes via the id just produced.
  // Failed inputs have no entry and are skipped.
  for (let inputIndex = 0; inputIndex < nodes.length; inputIndex++) {
    const input = nodes[inputIndex]!;
    const nodeId = createdIdByIndex.get(inputIndex);
    if (!nodeId || !Array.isArray(input.neighborIds)) continue;
    for (const otherId of input.neighborIds) {
      if (otherId === nodeId) continue;
      await MapNode.findByIdAndUpdate(nodeId, { $addToSet: { neighbors: otherId } });
      await MapNode.findByIdAndUpdate(otherId, { $addToSet: { neighbors: nodeId } });
    }
  }

  return { nodeIds: created, errors };
}

const GENERIC_TIER_NAMES: Partial<Record<MapTierType, string>> = {
  world: 'Known World',
  planet: 'Prime Planet',
  'super-continent': 'Central Super-continent',
  region: 'Central Region',
};

const GENERIC_TIER_DESCRIPTIONS: Partial<Record<MapTierType, string>> = {
  multiverse: 'The whole multiverse — every reality known to this world.',
  world: 'The known world, holding many lands and peoples.',
  planet: 'A single planet with continents, oceans and varied climates.',
  'super-continent': 'One vast super-continent of many lands.',
  region: 'A broad region of varied terrain and settlements.',
};

function seedMandatory(tierType: MapTierType): Record<string, unknown> {
  switch (tierType) {
    case 'planet':
    case 'super-continent':
      return {
        climate: 'Temperate',
        environment: 'Varied terrain of plains, forests and coasts',
        dangerLevel: 2,
        population: 1000000,
      };
    case 'region':
      return {
        terrainType: 'Mixed terrain',
        dangerLevel: 2,
        resources: ['Timber', 'Fresh water'],
        controllingFaction: 'Local authorities',
      };
    default:
      return {};
  }
}

function seedArea(tierType: MapTierType): { area: number; areaUnit: string } | undefined {
  switch (tierType) {
    case 'planet':
      return { area: 510, areaUnit: 'triệu km²' };
    case 'super-continent':
      return { area: 120, areaUnit: 'triệu km²' };
    case 'region':
      return { area: 12, areaUnit: 'triệu km²' };
    default:
      return undefined;
  }
}

/** Wire drafted sibling neighbour names to created node ids (unique names
 *  only — ambiguous duplicates are skipped rather than guessed). */
async function wireDraftNeighbors(createdIds: string[], draft: MapDraft): Promise<void> {
  const pairs: Array<{ name: string; neighbors: string[] }> = [];
  const walk = (nodes: MapDraftNode[]) => {
    for (const n of nodes) {
      pairs.push({ name: n.name, neighbors: n.neighborNames ?? [] });
      walk(n.children ?? []);
    }
  };
  walk(draft.nodes);
  const created = await MapNode.find({ _id: { $in: createdIds } }).select('name').lean();
  const byName = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const c of created) {
    if (byName.has(c.name)) ambiguous.add(c.name);
    byName.set(c.name, c._id.toString());
  }
  for (const { name, neighbors } of pairs) {
    if (ambiguous.has(name)) continue;
    const ownId = byName.get(name);
    if (!ownId) continue;
    for (const neighborName of neighbors) {
      if (ambiguous.has(neighborName)) continue;
      const otherId = byName.get(neighborName);
      if (!otherId || otherId === ownId) continue;
      await MapNode.findByIdAndUpdate(ownId, { $addToSet: { neighbors: otherId } });
      await MapNode.findByIdAndUpdate(otherId, { $addToSet: { neighbors: ownId } });
    }
  }
}

/**
 * Ensure the world has a world-level map skeleton. When the world has no
 * world-level nodes yet, first try the shared LLM generation flow
 * (`generateWorldMapSkeleton` — same core as the customiser AI draft) and
 * persist its validated draft; on any failure fall back to the deterministic
 * generic chain below so spawning never blocks on the LLM. The skeleton
 * stops above `location`. Idempotent: does nothing once any world-level
 * node exists. Playthrough spawning then attaches its starting `location`
 * under the deepest seeded/custom node.
 */
export async function ensureWorldMapSeeded(
  worldId: string,
  opts?: { model?: LanguageModel; providerOptions?: AgentProviderOptions; language?: string; signal?: AbortSignal },
): Promise<void> {
  const world = await World.findOne({ _id: worldId }).select('mapScale name genre description').lean();
  if (!world) {
    throw new AppError('World not found.', 404);
  }
  const scale = world.mapScale as WorldMapScale;
  if (!scale || !(scale in MAP_SCALE_TIERS)) {
    throw new AppError('World mapScale is required to seed the map.', 400);
  }
  const existing = await MapNode.countDocuments({ worldId, playthroughId: null });
  if (existing > 0) return;

  // Preferred path: one shared LLM generation flow (same validated draft the
  // customiser produces). Dynamic import avoids a module cycle
  // (mapDraftAgent imports constants from this file).
  if (opts?.model) {
    try {
      const { generateWorldMapSkeleton, draftToUpsertInputs } = await import('./mapDraftAgent');
      const draft = await generateWorldMapSkeleton({
        worldName: world.name,
        worldDescription: world.description ?? '',
        genre: world.genre,
        scale,
        model: opts.model,
        providerOptions: opts.providerOptions,
        language: opts.language ?? 'en',
        signal: opts.signal,
      });
      const existingAgain = await MapNode.countDocuments({ worldId, playthroughId: null });
      if (existingAgain > 0) return;
      const result = await upsertMapNodes({ worldId, playthroughId: null, nodes: draftToUpsertInputs(draft) });
      if (result.nodeIds.length > 0) {
        await wireDraftNeighbors(result.nodeIds, draft);
        return;
      }
      console.warn('[MapSeed] LLM skeleton persisted nothing — falling back to deterministic seed:', result.errors);
    } catch (err) {
      console.warn('[MapSeed] LLM skeleton generation failed — falling back to deterministic seed:', err);
    }
  }

  const tiers = (MAP_SCALE_TIERS[scale] as MapTierType[]).filter((t) => t !== 'location');
  const genericName = GENERIC_TIER_NAMES;
  const genericDescription = GENERIC_TIER_DESCRIPTIONS;

  let child: UpsertNodeInput | undefined;
  for (let i = tiers.length - 1; i >= 0; i--) {
    const tierType = tiers[i]!;
    const area = seedArea(tierType);
    child = {
      tierType,
      name: i === 0 ? world.name : genericName[tierType] ?? tierType,
      description: genericDescription[tierType] ?? '',
      ...(area ?? {}),
      pos: { x: 0.5, y: 0.5 },
      status: 'known',
      mandatory: seedMandatory(tierType),
      ...(child ? { children: [child] } : {}),
    };
  }
  if (child) {
    await upsertMapNodes({ worldId, playthroughId: null, nodes: [child] });
  }
}

export interface SpawnLocationSpec {
  name: string;
  description: string;
  mandatory: Record<string, unknown>;
}

/**
 * Generate the playthrough's starting location from world + parent context.
 * The spawn node previously carried hardcoded placeholder mandatory metrics
 * (type "Starting point", population 0, defense 0) that passed validation
 * but described nowhere. This asks the support model for a real place —
 * name, description and location-tier mandatory metrics grounded in the
 * parent — validated by the same `validateMandatory` gate as every node.
 * Throws on empty/invalid output so the route can fall back.
 */
export async function generateSpawnLocation(params: {
  world: { name: string; genre: string; description: string };
  parent: { name: string; tierType: string; description?: string; mandatory?: Record<string, unknown> };
  model: LanguageModel;
  providerOptions?: AgentProviderOptions;
  language: string;
  signal?: AbortSignal;
}): Promise<SpawnLocationSpec> {
  const prompt = `Invent the starting location where a story begins inside this world. It is a specific inhabited place (a town, village, outpost, harbor, enclave...) nested inside the parent place below — a settlement where ordinary daily life happens, sized as ONE location within its parent (its territory is a small fraction of the parent's, never the whole parent).

World: ${params.world.name} (${params.world.genre})
World description: ${params.world.description}
Parent place: ${params.parent.name} (${params.parent.tierType})${params.parent.description ? ` — ${params.parent.description}` : ''}
Parent metrics: ${JSON.stringify(params.parent.mandatory ?? {})}

Respond with ONLY a JSON object: {"name": string, "description": string (1-2 sentences), "mandatory": {"type": string (kind of settlement), "population": number (inhabitants, > 0 for a settlement), "defense": number (0-10 defensive strength), "leader": string (who leads it, may be "" only if truly leaderless)}}. Write all strings in language code "${params.language}". Ground every value in this specific world and parent; no generic filler.`;
  const result = streamText({
    model: params.model,
    providerOptions: params.providerOptions,
    abortSignal: params.signal,
    system: 'You invent grounded starting settlements for interactive stories. Respond with the JSON object only, no fences, no explanation.',
    prompt,
    temperature: 0.5,
  });
  const parsed = extractJson(await result.text) as
    | { name?: unknown; description?: unknown; mandatory?: Record<string, unknown> }
    | null;
  const name = typeof parsed?.name === 'string' ? parsed.name.trim() : '';
  const description = typeof parsed?.description === 'string' ? parsed.description.trim() : '';
  if (!name || !description || !parsed?.mandatory) {
    throw new Error('Spawn location generation returned an incomplete spec');
  }
  return { name, description, mandatory: validateMandatory('location', parsed.mandatory) };
}

export interface IntermediateNodeSpec {
  name: string;
  description: string;
  mandatory: Record<string, unknown>;
  area?: number;
  areaUnit?: string;
  pos: { x: number; y: number };
}

type SpawnParentNode = {
  _id: { toString(): string };
  worldId?: { toString(): string };
  parentId?: { toString(): string } | null;
  playthroughId?: { toString(): string } | null;
  tierType: MapTierType;
  level: number;
  name: string;
  description?: string;
  mandatory?: Record<string, unknown>;
  area?: number;
  areaUnit?: string;
  archivedAt?: Date | null;
  createdAt?: Date;
};

/** Format an area magnitude in km² into a tier-appropriate unit + value. */
function areaFromKm2(km2: number): { area: number; areaUnit: string } {
  if (km2 >= 1e9) return { area: Math.round((km2 / 1e9) * 100) / 100, areaUnit: 'tỷ km²' };
  if (km2 >= 1e6) return { area: Math.round((km2 / 1e6) * 100) / 100, areaUnit: 'triệu km²' };
  if (km2 >= 1e3) return { area: Math.round((km2 / 1e3) * 10) / 10, areaUnit: 'nghìn km²' };
  return { area: Math.round(km2), areaUnit: 'km²' };
}

function fallbackIntermediateSpec(parent: SpawnParentNode, childTier: MapTierType, siblingCount: number): IntermediateNodeSpec {
  const parentKm2 =
    typeof parent.area === 'number' && parent.area > 0 ? areaUnitToKm2(parent.area, parent.areaUnit) : null;
  const seeded = seedArea(childTier);
  const areaPart = parentKm2 !== null ? areaFromKm2(parentKm2 / 20) : seeded;
  return {
    name: GENERIC_TIER_NAMES[childTier] ?? childTier,
    description: GENERIC_TIER_DESCRIPTIONS[childTier] ?? '',
    mandatory: seedMandatory(childTier),
    ...(areaPart ?? {}),
    pos: clampPoint({ x: 0.3 + siblingCount * 0.12, y: 0.55 }),
  };
}

/**
 * Generate one missing intermediate-tier node (e.g. a region under a planet
 * that has none) from world + parent context. LLM-first with validateMandatory
 * + area presence checks; deterministic fallback spec on any failure so the
 * caller can always persist a valid node.
 */
export async function generateIntermediateNode(params: {
  world: { name: string; genre: string; description: string };
  parent: SpawnParentNode;
  childTier: MapTierType;
  siblingCount: number;
  model?: LanguageModel;
  providerOptions?: AgentProviderOptions;
  language: string;
  signal?: AbortSignal;
}): Promise<IntermediateNodeSpec> {
  const fallback = () => fallbackIntermediateSpec(params.parent, params.childTier, params.siblingCount);
  if (!params.model) return fallback();
  try {
    const mandatoryKeys = MANDATORY_KEYS[params.childTier];
    const prompt = `Invent ONE child place of tier "${params.childTier}" inside the parent below. It must be a plausible subdivision of the parent: its territory is materially smaller than the parent's (roughly between 1/10 and 1/10000 of the parent area), never the whole parent.

World: ${params.world.name} (${params.world.genre})
World description: ${params.world.description}
Parent place: ${params.parent.name} (${params.parent.tierType})${params.parent.description ? ` — ${params.parent.description}` : ''}
Parent metrics: ${JSON.stringify(params.parent.mandatory ?? {})}
Parent area: ${params.parent.area !== undefined ? `${params.parent.area} ${params.parent.areaUnit ?? ''}` : 'unbounded'}

Respond with ONLY a JSON object: {"name": string, "description": string (1-2 sentences), "mandatory": {${mandatoryKeys.map((k) => `"${k}": value`).join(', ')}}, "area": number (this child's own territory magnitude), "areaUnit": string (one of km², nghìn km², triệu km², tỷ km²), "pos": {"x": number 0..1, "y": number 0..1}}. Mandatory keys are FIXED for this tier: ${mandatoryKeys.join(', ')} (dangerLevel is 1-10, resources is an array of strings, numeric keys are numbers). Write all strings in language code "${params.language}". Ground every value in this specific world and parent; no generic filler.`;
    const result = streamText({
      model: params.model,
      providerOptions: params.providerOptions,
      abortSignal: params.signal,
      system: 'You invent grounded subdivisions for interactive-story maps. Respond with the JSON object only, no fences, no explanation.',
      prompt,
      temperature: 0.6,
    });
    const parsed = extractJson(await result.text) as
      | { name?: unknown; description?: unknown; mandatory?: Record<string, unknown>; area?: unknown; areaUnit?: unknown; pos?: { x?: unknown; y?: unknown } }
      | null;
    const name = typeof parsed?.name === 'string' ? parsed.name.trim() : '';
    const description = typeof parsed?.description === 'string' ? parsed.description.trim() : '';
    if (!name || !description || !parsed?.mandatory) {
      throw new Error('Intermediate node generation returned an incomplete spec');
    }
    const mandatory = validateMandatory(params.childTier, parsed.mandatory);
    const unbounded = UNBOUNDED_TIERS.has(params.childTier);
    const area = typeof parsed.area === 'number' && parsed.area > 0 ? parsed.area : undefined;
    if (!unbounded && area === undefined) {
      throw new Error('Intermediate node generation returned no valid area');
    }
    const areaUnit =
      typeof parsed.areaUnit === 'string' && parsed.areaUnit.trim() ? parsed.areaUnit.trim() : defaultAreaUnit(params.childTier);
    const pos =
      parsed.pos && typeof parsed.pos.x === 'number' && typeof parsed.pos.y === 'number'
        ? clampPoint({ x: parsed.pos.x, y: parsed.pos.y })
        : fallback().pos;
    return {
      name,
      description,
      mandatory,
      ...(unbounded ? {} : { area, areaUnit }),
      pos,
    };
  } catch (err) {
    console.warn('[MapSeed] intermediate node generation failed — using deterministic spec:', err);
    return fallback();
  }
}

/** Next tier down from `current` within a scale chain (by absolute level). */
function nextTierDown(scale: WorldMapScale, current: MapTierType): MapTierType | undefined {
  const chain = MAP_SCALE_TIERS[scale] as MapTierType[];
  const levels: Record<string, number> = { multiverse: 0, world: 1, planet: 2, 'super-continent': 2, region: 3, location: 4 };
  const targetLevel = (levels[current] ?? 0) + 1;
  return chain.find((t) => t !== 'location' && levels[t] === targetLevel);
}

/** Safest-region ranking: lowest dangerLevel, then earliest created, then name. */
function pickSafestRegion(regions: SpawnParentNode[]): SpawnParentNode {
  const dangerOf = (n: SpawnParentNode): number => {
    const d = (n.mandatory as { dangerLevel?: unknown } | undefined)?.dangerLevel;
    return typeof d === 'number' && Number.isFinite(d) ? d : 999;
  };
  return [...regions].sort((a, b) => {
    const byDanger = dangerOf(a) - dangerOf(b);
    if (byDanger !== 0) return byDanger;
    const byCreated = (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0);
    if (byCreated !== 0) return byCreated;
    return a.name.localeCompare(b.name);
  })[0]!;
}

/**
 * Resolve the region that will parent a new playthrough's spawn location.
 *
 * `requestedId` is the node the user picked in the create-playthrough modal
 * (e.g. a planet under the world root): the spawn region is the safest
 * region AT or BELOW it. Without a request, the safest region in the whole
 * world wins. When the chosen branch (or the whole map) has no region yet,
 * the missing tiers are generated down from the deepest existing node
 * (LLM-first via `generateIntermediateNode`, deterministic fallback) so a
 * spawn parent always exists. Invalid explicit requests (other world,
 * playthrough-scoped, archived, location tier, unknown id) throw AppError
 * 400 BEFORE any playthrough is created.
 */
export async function resolveSpawnParent(
  worldId: string,
  requestedId?: string,
  opts?: { model?: LanguageModel; providerOptions?: AgentProviderOptions; language?: string; signal?: AbortSignal },
): Promise<SpawnParentNode> {
  const world = await World.findById(worldId).select('mapScale name genre description').lean();
  if (!world) {
    throw new AppError('World not found.', 404);
  }
  const scale = world.mapScale as WorldMapScale;
  const nodes = (await MapNode.find({ worldId, playthroughId: null })
    .sort({ createdAt: 1 })
    .lean()) as unknown as SpawnParentNode[];
  const live = nodes.filter((n) => !n.archivedAt);
  const byId = new Map(live.map((n) => [n._id.toString(), n]));
  const childrenOf = new Map<string, SpawnParentNode[]>();
  for (const n of live) {
    const pid = n.parentId?.toString();
    if (pid && byId.has(pid)) {
      const arr = childrenOf.get(pid) ?? [];
      arr.push(n);
      childrenOf.set(pid, arr);
    }
  }
  const descendantRegions = (anchorId: string): SpawnParentNode[] => {
    const out: SpawnParentNode[] = [];
    const stack = [...(childrenOf.get(anchorId) ?? [])];
    const seen = new Set<string>([anchorId]);
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (seen.has(cur._id.toString())) continue;
      seen.add(cur._id.toString());
      if (cur.tierType === 'region') out.push(cur);
      stack.push(...(childrenOf.get(cur._id.toString()) ?? []));
    }
    return out;
  };

  let anchor: SpawnParentNode | null = null;
  if (requestedId) {
    const raw = (await MapNode.findById(requestedId).lean()) as unknown as SpawnParentNode | null;
    if (!raw) {
      throw new AppError(`Spawn node "${requestedId}" does not exist. Pick a region or a place above it in this world.`, 400);
    }
    if (raw.worldId?.toString() !== worldId.toString()) {
      throw new AppError('Spawn node belongs to a different world.', 400);
    }
    if (raw.playthroughId) {
      throw new AppError('Spawn node must be a world-level place, not a node from another playthrough.', 400);
    }
    if (raw.archivedAt) {
      throw new AppError('Spawn node is archived — pick an active place.', 400);
    }
    if (raw.tierType === 'location') {
      throw new AppError('Spawn node must be a region or a place above it — the starting location is generated under a region.', 400);
    }
    anchor = byId.get(raw._id.toString()) ?? raw;
  }

  if (anchor?.tierType === 'region') return anchor;
  const candidates = anchor ? descendantRegions(anchor._id.toString()) : live.filter((n) => n.tierType === 'region');
  if (candidates.length > 0) return pickSafestRegion(candidates);

  // No region in the chosen branch (or anywhere): generate the missing
  // tiers down from the anchor (or the earliest root) until a region exists.
  let current: SpawnParentNode | null =
    anchor ?? live.find((n) => !n.parentId || !byId.has(n.parentId?.toString() ?? '')) ?? live[0] ?? null;
  if (!current) {
    throw new AppError('World map is empty — cannot determine a spawn point.', 400);
  }
  for (let i = 0; i < 6 && current.tierType !== 'region'; i++) {
    const nextTier = nextTierDown(scale, current.tierType);
    if (!nextTier) break;
    const siblings = childrenOf.get(current._id.toString()) ?? [];
    const spec = await generateIntermediateNode({
      world: { name: world.name, genre: world.genre, description: world.description ?? '' },
      parent: current,
      childTier: nextTier,
      siblingCount: siblings.length,
      model: opts?.model,
      providerOptions: opts?.providerOptions,
      language: opts?.language ?? 'en',
      signal: opts?.signal,
    });
    const persist = async (s: IntermediateNodeSpec) =>
      upsertMapNodes({
        worldId,
        playthroughId: null,
        nodes: [
          {
            parentId: current!._id.toString(),
            tierType: nextTier,
            name: s.name,
            description: s.description,
            ...(s.area !== undefined ? { area: s.area } : {}),
            ...(s.areaUnit ? { areaUnit: s.areaUnit } : {}),
            pos: s.pos,
            mandatory: s.mandatory,
            status: 'known',
          },
        ],
      });
    let result = await persist(spec).catch(() => null);
    if (!result || result.nodeIds.length === 0) {
      // LLM spec rejected by a barrier (e.g. area scale) — deterministic retry.
      result = await persist(fallbackIntermediateSpec(current, nextTier, siblings.length));
    }
    const newId = result?.nodeIds[0];
    if (!newId) {
      throw new AppError('Failed to prepare a spawn region for this world.', 400);
    }
    const created = (await MapNode.findById(newId).lean()) as unknown as SpawnParentNode;
    childrenOf.set(current._id.toString(), [...siblings, created]);
    byId.set(created._id.toString(), created);
    current = created;
  }
  if (current.tierType !== 'region') {
    throw new AppError('Could not prepare a spawn region for this world.', 400);
  }
  return current;
}
