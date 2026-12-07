import { MapNode, tierLevel, type MapTierType } from '../models/MapNode';
import { World, MAP_SCALE_TIERS, type WorldMapScale } from '../models/World';
import { AppError } from '../utils/AppError';
import { clampPoint } from '../services/story/mapGeometry';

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
    dynamicStats: normalizeDynamicStats(input.dynamicStats),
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
 */
export async function upsertMapNodes(params: {
  worldId: string;
  playthroughId?: string | null;
  chapterId?: string | null;
  nodes: UpsertNodeInput[];
}): Promise<{ nodeIds: string[] }> {
  const { worldId, playthroughId = null, chapterId = null, nodes } = params;
  const created: string[] = [];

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

  for (let inputIndex = 0; inputIndex < nodes.length; inputIndex++) {
    const input = nodes[inputIndex]!;
    if (input.id) {
      const existing = await MapNode.findById(input.id).lean();
      if (existing) {
        const unbounded = UNBOUNDED_TIERS.has(existing.tierType);
        let mandatoryUpdate: Record<string, unknown> | undefined;
        if (input.mandatory !== undefined) {
          // Partial mandatory updates merge over the stored values, then the
          // full fixed key set is re-validated.
          mandatoryUpdate = validateMandatory(existing.tierType, {
            ...(existing.mandatory ?? {}),
            ...input.mandatory,
          });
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
            ...(input.dynamicStats ? { dynamicStats: normalizeDynamicStats(input.dynamicStats) } : {}),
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
    if (input.parentId) {
      const parent = await MapNode.findById(input.parentId).lean();
      if (!parent || parent.worldId.toString() !== worldId) {
        throw new AppError('Parent node not found in this world.', 400);
      }
      parentLevel = parent.level;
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
      created,
    );
    createdIdByIndex.set(inputIndex, id);
    // Wire the parent↔child travel edge for nodes created by parentId (the
    // children-recursion path wires its own edges inside createNodeTree).
    // Without this a freshly discovered place stands detached from the
    // movement graph and travelTo it is silently skipped.
    if (input.parentId) {
      await MapNode.findByIdAndUpdate(id, { $addToSet: { connectedNodeIds: input.parentId } });
      await MapNode.findByIdAndUpdate(input.parentId, { $addToSet: { connectedNodeIds: id } });
    }
  }

  // Wire symmetric same-tier neighbours (by id) — for updated nodes via
  // their input id, for newly created nodes via the id just produced.
  for (let inputIndex = 0; inputIndex < nodes.length; inputIndex++) {
    const input = nodes[inputIndex]!;
    const nodeId = input.id ?? createdIdByIndex.get(inputIndex);
    if (!nodeId || !Array.isArray(input.neighborIds)) continue;
    for (const otherId of input.neighborIds) {
      if (otherId === nodeId) continue;
      await MapNode.findByIdAndUpdate(nodeId, { $addToSet: { neighbors: otherId } });
      await MapNode.findByIdAndUpdate(otherId, { $addToSet: { neighbors: nodeId } });
    }
  }

  return { nodeIds: created };
}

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

/**
 * Ensure the world has a minimal world-level map skeleton. When the world has
 * no world-level nodes yet, seed one chain from the top tier down to (but not
 * including) `location`, e.g. scale `planet` → planet → region. Idempotent:
 * does nothing once any world-level node exists. Playthrough spawning then
 * attaches its starting `location` under the deepest seeded/custom node.
 */
export async function ensureWorldMapSeeded(worldId: string): Promise<void> {
  const world = await World.findOne({ _id: worldId }).select('mapScale name').lean();
  if (!world) {
    throw new AppError('World not found.', 404);
  }
  const scale = world.mapScale as WorldMapScale;
  if (!scale || !(scale in MAP_SCALE_TIERS)) {
    throw new AppError('World mapScale is required to seed the map.', 400);
  }
  const existing = await MapNode.countDocuments({ worldId, playthroughId: null });
  if (existing > 0) return;

  const tiers = (MAP_SCALE_TIERS[scale] as MapTierType[]).filter((t) => t !== 'location');
  const genericName: Partial<Record<MapTierType, string>> = {
    world: 'Known World',
    planet: 'Prime Planet',
    'super-continent': 'Central Super-continent',
    region: 'Central Region',
  };
  const genericDescription: Partial<Record<MapTierType, string>> = {
    multiverse: 'The whole multiverse — every reality known to this world.',
    world: 'The known world, holding many lands and peoples.',
    planet: 'A single planet with continents, oceans and varied climates.',
    'super-continent': 'One vast super-continent of many lands.',
    region: 'A broad region of varied terrain and settlements.',
  };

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
