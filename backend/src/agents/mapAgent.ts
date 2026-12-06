import { MapNode, tierLevel, type MapTierType } from '../models/MapNode';
import { World, MAP_SCALE_TIERS, type WorldMapScale } from '../models/World';
import { AppError } from '../utils/AppError';
import { clampPoint } from '../services/story/mapGeometry';

// ── Multiverse map (MapNode) ────────────────────────────────────────────────

/** The top tier (root) for a world scale, or null when the scale is unknown/legacy. */
export function topTierForScale(scale: string | undefined): MapTierType | null {
  if (scale && scale in MAP_SCALE_TIERS) {
    return MAP_SCALE_TIERS[scale as WorldMapScale][0] as MapTierType;
  }
  return null;
}

/** Locked mandatory metrics per tier (the agent must NOT recreate these). */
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
  topTier: MapTierType | null,
  topLevel: number,
  created: string[],
): Promise<string> {
  const level = levelForTier(input.tierType);
  // Barrier: never create above the world top tier, never skip a tier, root must be the top.
  if (topTier) {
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
  }
  const mandatory = { ...defaultMandatory(input.tierType), ...(input.mandatory ?? {}) };
  const node = await MapNode.create({
    worldId,
    parentId,
    playthroughId,
    level,
    tierType: input.tierType,
    name: input.name,
    description: input.description ?? '',
    area: typeof input.area === 'number' && input.area > 0 ? input.area : undefined,
    areaUnit: input.areaUnit || defaultAreaUnit(input.tierType),
    pos: clampPoint(input.pos),
    neighbors: [],
    connectedNodeIds: input.connectedNodeIds ?? [],
    portalEdgeIds: input.portalEdgeIds ?? [],
    status: input.status ?? 'known',
    mandatory,
    dynamicStats: input.dynamicStats ?? [],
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

  // Resolve the world top tier (barrier) — skipped for legacy worlds without a scale.
  const world = await World.findOne({ _id: worldId }).select('mapScale').lean();
  const topTier = topTierForScale(world?.mapScale);
  const topLevel = topTier ? tierLevel(topTier) : 0;

  for (const input of nodes) {
    if (input.id) {
      const existing = await MapNode.findById(input.id).lean();
      if (existing) {
        await MapNode.findByIdAndUpdate(input.id, {
          $set: {
            ...(input.name ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(typeof input.area === 'number' ? { area: input.area } : {}),
            ...(input.areaUnit ? { areaUnit: input.areaUnit } : {}),
            ...(input.pos ? { pos: clampPoint(input.pos) } : {}),
            ...(input.status ? { status: input.status } : {}),
            ...(input.portalEdgeIds ? { portalEdgeIds: input.portalEdgeIds } : {}),
            ...(input.mandatory ? { mandatory: { ...defaultMandatory(input.tierType), ...input.mandatory } } : {}),
            ...(input.dynamicStats ? { dynamicStats: input.dynamicStats } : {}),
          },
        });
        created.push(input.id);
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
    void id;
  }

  // Wire symmetric same-tier neighbours (by id).
  for (const input of nodes) {
    if (!input.id || !Array.isArray(input.neighborIds)) continue;
    for (const otherId of input.neighborIds) {
      if (otherId === input.id) continue;
      await MapNode.findByIdAndUpdate(input.id, { $addToSet: { neighbors: otherId } });
      await MapNode.findByIdAndUpdate(otherId, { $addToSet: { neighbors: input.id } });
    }
  }

  return { nodeIds: created };
}