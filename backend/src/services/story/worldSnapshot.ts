import { Chapter } from '../../models/Chapter';
import { Arc } from '../../models/Arc';
import { Character } from '../../models/Character';
import { Item } from '../../models/Item';
import { SpecialItem } from '../../models/SpecialItem';
import { Playthrough } from '../../models/Playthrough';
import { World } from '../../models/World';
import { SpecialItemTemplate } from '../../models/SpecialItemTemplate';
import { Relationship } from '../../models/Relationship';
import { ConsequenceSeed } from '../../models/ConsequenceSeed';
import { CombatEncounter } from '../../models/CombatEncounter';
import { Organization } from '../../models/Organization';
import { Continent } from '../../models/Continent';
import { Region } from '../../models/Region';
import { Location } from '../../models/Location';
import { MapNode } from '../../models/MapNode';
import type {
  IWorldSnapshot,
  ILocationNode,
  IMapNodeRef,
  IReachableNode,
  ICharacterRef,
  IEntityRef,
  IRelationshipRef,
  IConsequenceSeedRef,
  ICombatRef,
  IOrganizationRef,
} from '../../types/agent.types';
import { DEFAULT_MOVEMENT, type IMovement } from '../../types/character.types';
import {
  clampPoint,
  directionBetween,
} from './mapGeometry';
import {
  reachableWithin,
  reconstructPath,
  type MovementGraph,
  type MovementNode,
} from './movementGraph';

export interface BuildSnapshotParams {
  playthroughId: string;
  playerChoice: string;
  language: string;
  /** Cap recent chapters for tests; undefined = read the WHOLE current arc. */
  recentChapterLimit?: number;
}

type LocDoc = {
  _id: { toString(): string };
  regionId: { toString(): string };
  name: string;
  type: string;
  description: string;
  status: string;
  area?: number;
  areaUnit?: string;
  pos?: { x: number; y: number };
  connectedLocations?: Array<{ toString(): string }>;
  dynamicStats?: Array<{ k: string; v: string | number | boolean }>;
};

type RegionDoc = {
  _id: { toString(): string };
  continentId: { toString(): string };
  name: string;
  terrainType: string;
  dangerLevel: number;
  area?: number;
  areaUnit?: string;
  center?: { x: number; y: number };
  neighborRegions?: Array<{ toString(): string }>;
};

type ContinentDoc = {
  _id: { toString(): string };
  name: string;
  terrainType: string;
  area?: number;
  areaUnit?: string;
};

function toLocNode(
  loc: LocDoc,
): ILocationNode {
  return {
    id: loc._id.toString(),
    name: loc.name,
    type: loc.type,
    description: loc.description,
    status: loc.status,
    area: loc.area ?? 0,
    areaUnit: loc.areaUnit,
    pos: clampPoint(loc.pos),
    connectedLocationIds: (loc.connectedLocations ?? []).map((id) => id.toString()),
    dynamicStats: Object.fromEntries((loc.dynamicStats ?? []).map((s) => [s.k, s.v])),
  };
}

type MapNodeDoc = {
  _id: { toString(): string };
  parentId?: { toString(): string } | null;
  level: number;
  tierType: string;
  name: string;
  description: string;
  status: string;
  area?: number;
  areaUnit?: string;
  pos?: { x: number; y: number };
  neighbors?: Array<{ toString(): string }>;
  connectedNodeIds?: Array<{ toString(): string }>;
  mandatory?: Record<string, unknown>;
  dynamicStats?: Array<{ k: string; v: string | number | boolean }>;
};

function toMapNodeRef(n: MapNodeDoc): IMapNodeRef {
  return {
    id: n._id.toString(),
    name: n.name,
    tierType: n.tierType,
    level: n.level,
    description: n.description,
    status: n.status,
    area: n.area,
    areaUnit: n.areaUnit,
    pos: clampPoint(n.pos),
    parentId: n.parentId ? n.parentId.toString() : null,
    neighborIds: (n.neighbors ?? []).map((id) => id.toString()),
    connectedNodeIds: (n.connectedNodeIds ?? []).map((id) => id.toString()),
    mandatory: n.mandatory,
    dynamicStats: Object.fromEntries((n.dynamicStats ?? []).map((s) => [s.k, s.v])),
  };
}

function toMovementNode(n: MapNodeDoc): MovementNode {
  return {
    id: n._id.toString(),
    name: n.name,
    tierType: n.tierType,
    level: n.level,
    pos: clampPoint(n.pos),
    area: n.area,
    areaUnit: n.areaUnit,
    connectedNodeIds: (n.connectedNodeIds ?? []).map((id) => id.toString()),
  };
}

/**
 * Build the multiverse map + movement context from MapNode documents.
 * Returns the `mapTree` skeleton and the protagonist's reachable nodes.
 */
async function buildMapNodeContext(
  worldId: string,
  scale: string | undefined,
  currentNodeId: string | null | undefined,
  protagonist: { movement?: IMovement } | undefined,
): Promise<{ mapTree: IWorldSnapshot['mapTree']; movement?: IWorldSnapshot['movement'] }> {
  const nodes = (await MapNode.find({ worldId }).lean()) as unknown as MapNodeDoc[];
  const nodeRefs = nodes.map(toMapNodeRef);

  let currentId = currentNodeId ?? null;
  if (!currentId || !nodes.some((n) => n._id.toString() === currentId)) {
    // Top node = the one without a parent; fall back to the minimum level.
    const top = nodes.find((n) => !n.parentId) ?? nodes.reduce<MapNodeDoc | null>(
      (best, n) => (best === null || n.level < best.level ? n : best),
      null,
    );
    currentId = top?._id.toString() ?? nodes[0]?._id.toString() ?? null;
  }

  const mapTree: IWorldSnapshot['mapTree'] = {
    scale,
    nodes: nodeRefs,
    currentNodeId: currentId,
  };

  // ── Movement reachability ──
  const move: IMovement = protagonist?.movement ?? DEFAULT_MOVEMENT;
  const graph: MovementGraph = new Map();
  for (const n of nodes) graph.set(n._id.toString(), toMovementNode(n));

  let reachable: IReachableNode[] = [];
  if (currentId && graph.has(currentId)) {
    const reach = reachableWithin(currentId, move, graph);
    const cur = graph.get(currentId)!;
    reachable = [...reach.entries()]
      .filter(([id]) => id !== currentId)
      .map(([id, entry]) => {
        const target = graph.get(id)!;
        const path = reconstructPath(reach, currentId!, id).slice(1);
        return {
          id,
          name: target.name ?? id,
          tierType: target.tierType,
          level: target.level,
          costKm: Math.round(entry.costKm * 100) / 100,
          direction: directionBetween(cur.pos, target.pos),
          path,
        };
      })
      .sort((a, b) => a.costKm - b.costKm);
  }

  return {
    mapTree,
    movement: { mode: move.mode, range: move.range, unit: move.unit, reachable },
  };
}

/**
 * Assemble the deterministic WorldSnapshot shared by the context agent and both
 * writer passes. Level-of-detail by radius:
 *   L0 current + reachable · L1 same-region nearby · L2 map skeleton · L3 adjacent regions
 */
export async function buildWorldSnapshot(params: BuildSnapshotParams): Promise<IWorldSnapshot> {
  const { playthroughId, playerChoice, language } = params;
  const recentChapterLimit = params.recentChapterLimit;

  const playthrough = await Playthrough.findById(playthroughId).lean();
  if (!playthrough) throw new Error('Playthrough not found');

  const world = await World.findById(playthrough.worldId).lean();
  if (!world) throw new Error('World not found');
  const totalArea = world.totalArea;
  const areaUnit = world.areaUnit;

  const [
    characters,
    items,
    specialItems,
    specialItemTemplates,
    relationships,
    allConsequences,
    activeCombatDoc,
    continents,
    organizations,
  ] = await Promise.all([
    Character.find({ playthroughId, archivedAt: null }).lean(),
    Item.find({ playthroughId, archivedAt: null }).lean(),
    SpecialItem.find({ playthroughId, archivedAt: null }).lean(),
    SpecialItemTemplate.find({ worldId: playthrough.worldId }).lean(),
    Relationship.find({ playthroughId }).lean(),
    ConsequenceSeed.find({ playthroughId, activated: false }).lean(),
    CombatEncounter.findOne({ playthroughId, status: 'active' }).lean(),
    Continent.find({ worldId: playthrough.worldId }).lean(),
    Organization.find({ playthroughId, archivedAt: null }).lean(),
  ]);

  // ── Geography (L0/L1/L2/L3) ────────────────────────────────────────────
  let currentContinent: IWorldSnapshot['map']['currentContinent'] = null;
  let currentRegion: IWorldSnapshot['map']['currentRegion'] = null;
  let currentLocationNode: ILocationNode | null = null;
  let reachableLocations: ILocationNode[] = [];
  let nearbyLocations: ILocationNode[] = [];
  let adjacentRegions: IWorldSnapshot['map']['adjacentRegions'] = [];
  let undiscoveredCount = 0;

  const contById = new Map(continents.map((c) => [c._id.toString(), c]));

  let regionDoc: RegionDoc | null = null;
  let continentDoc: ContinentDoc | null = null;

  if (playthrough.currentLocationId) {
    const current = (await Location.findById(playthrough.currentLocationId).lean()) as unknown as LocDoc | null;
    if (current) {
      regionDoc = (await Region.findById(current.regionId).lean()) as unknown as RegionDoc | null;
      if (regionDoc) {
        continentDoc = (contById.get(regionDoc.continentId.toString()) as unknown as ContinentDoc) ?? null;
      }
      currentLocationNode = toLocNode(current);

      // Reachable (L0): connectedLocations of the current location.
      const connectedIds = (current.connectedLocations ?? []).map((id) => id.toString());
      if (connectedIds.length > 0) {
        const reach = (await Location.find({ _id: { $in: connectedIds } }).lean()) as unknown as LocDoc[];
        reachableLocations = reach.map((l) => toLocNode(l));
      }

      // Nearby (L1): same region, known/visited, excluding current.
      const near = (await Location.find({
        regionId: current.regionId,
        playthroughId,
        status: { $in: ['known', 'visited'] },
        _id: { $ne: current._id as unknown as import('mongoose').Types.ObjectId },
        archivedAt: null,
      }).lean()) as unknown as LocDoc[];
      nearbyLocations = near.map((l) => toLocNode(l));

      undiscoveredCount = await Location.countDocuments({
        regionId: current.regionId,
        playthroughId,
        status: 'undiscovered',
        archivedAt: null,
      });
    }
  } else if (continents.length > 0) {
    // Fallback: no currentLocationId → first continent/region.
    continentDoc = continents[0] as unknown as ContinentDoc;
    const firstRegion = (await Region.findOne({ continentId: continentDoc!._id }).lean()) as unknown as RegionDoc | null;
    regionDoc = firstRegion;
    if (firstRegion) {
      const near = (await Location.find({
        regionId: firstRegion._id,
        playthroughId,
        status: { $in: ['known', 'visited'] },
        archivedAt: null,
      }).lean()) as unknown as LocDoc[];
      nearbyLocations = near.map((l) => toLocNode(l));
      undiscoveredCount = await Location.countDocuments({
        regionId: firstRegion._id,
        playthroughId,
        status: 'undiscovered',
        archivedAt: null,
      });
    }
  }

  if (continentDoc) {
    currentContinent = {
      id: continentDoc._id.toString(),
      name: continentDoc.name,
      terrainType: continentDoc.terrainType,
      area: continentDoc.area ?? 0,
      areaUnit: continentDoc.areaUnit,
    };
  }
  if (regionDoc) {
    currentRegion = {
      id: regionDoc._id.toString(),
      name: regionDoc.name,
      terrainType: regionDoc.terrainType,
      dangerLevel: regionDoc.dangerLevel,
      area: regionDoc.area ?? 0,
      areaUnit: regionDoc.areaUnit,
      center: clampPoint(regionDoc.center),
      neighborRegionIds: (regionDoc.neighborRegions ?? []).map((id) => id.toString()),
    };
    // Adjacent regions (L3).
    const adjIds = (regionDoc.neighborRegions ?? []).map((id) => id.toString());
    if (adjIds.length > 0) {
      const adj = (await Region.find({ _id: { $in: adjIds } }).lean()) as unknown as Array<{
        _id: { toString(): string };
        name: string;
        terrainType: string;
        dangerLevel: number;
        area?: number;
        areaUnit?: string;
      }>;
      adjacentRegions = adj.map((r) => ({
        id: r._id.toString(),
        name: r.name,
        terrainType: r.terrainType,
        dangerLevel: r.dangerLevel,
        area: r.area ?? 0,
        areaUnit: r.areaUnit,
      }));
    }
  }

  // ── Chapters / arcs ────────────────────────────────────────────────────
  let recentChapters: Array<{ content: string; chapterIndex: number }> = [];
  const activeArc = await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 }).select('_id').lean();
  const currentArcId: string | undefined = activeArc?._id.toString();
  if (currentArcId) {
    if (recentChapterLimit) {
      recentChapters = await Chapter.find({ arcId: currentArcId })
        .sort({ chapterIndex: -1 })
        .limit(recentChapterLimit)
        .select('content chapterIndex')
        .lean();
      recentChapters.reverse();
    } else {
      recentChapters = await Chapter.find({ arcId: currentArcId })
        .sort({ chapterIndex: 1 })
        .select('content chapterIndex')
        .lean();
    }
  }

  let bridgeChapter: { content: string; chapterIndex: number } | null = null;
  if (recentChapters.length === 0) {
    const prevArc = await Arc.findOne({ playthroughId, status: 'completed' })
      .sort({ arcIndex: -1 })
      .select('_id')
      .lean();
    if (prevArc) {
      const lastCh = await Chapter.findOne({ arcId: prevArc._id })
        .sort({ chapterIndex: -1 })
        .select('content chapterIndex')
        .lean();
      if (lastCh) {
        bridgeChapter = { content: lastCh.content ?? '', chapterIndex: lastCh.chapterIndex };
      }
    }
  }

  const previousArcs = await Arc.find({ playthroughId, status: 'completed' })
    .sort({ arcIndex: 1 })
    .select('title summary arcIndex')
    .lean();

  // ── Entities → refs ────────────────────────────────────────────────────
  const characterRefs: ICharacterRef[] = characters.map((c) => ({
    name: c.name,
    role: c.role as 'protagonist' | 'npc',
    status: (c as { status?: string }).status ?? 'active',
    description: c.description,
    dynamicStats: Object.fromEntries(c.dynamicStats.map((s) => [s.k, s.v])),
    background: (c as { background?: string }).background || '',
    personality: (c as { personality?: string }).personality || '',
    goals: (c as { goals?: string }).goals || '',
    appearance: (c as { appearance?: string }).appearance || '',
  }));

  const itemRefs: IEntityRef[] = items.map((i) => ({
    name: i.name,
    rarity: i.rarity ?? 'common',
    status: (i as { status?: string }).status ?? 'active',
    category: undefined,
  }));
  const specialItemRefs: IEntityRef[] = specialItems.map((si) => ({
    name: si.name,
    rarity: si.rarity ?? 'common',
    status: (si as { status?: string }).status ?? 'active',
    category: si.category,
  }));

  const relationshipRefs: IRelationshipRef[] = relationships.map((r) => {
    const a = characters.find((c) => c._id.toString() === r.characterA.toString());
    const b = characters.find((c) => c._id.toString() === r.characterB.toString());
    return { characterA: a?.name || 'Unknown', characterB: b?.name || 'Unknown', type: r.type, intensity: r.intensity };
  });

  const chapterCount = await Chapter.countDocuments({ playthroughId });
  const matureSeeds = allConsequences.filter((s) => chapterCount >= s.triggerChapterIndex + s.minChapterDelay);
  const consequenceRefs: IConsequenceSeedRef[] = matureSeeds.map((s) => ({
    description: s.description,
    impact: s.impact,
    tags: s.tags,
    triggerChapterIndex: s.triggerChapterIndex,
  }));

  const activeCombat: ICombatRef | null = activeCombatDoc
    ? {
        combatId: activeCombatDoc._id.toString(),
        context: activeCombatDoc.context,
        status: activeCombatDoc.status,
        combatants: activeCombatDoc.combatants.map((c) => ({
          name: c.name,
          side: c.side,
          currentHp: c.currentHp,
          maxHp: c.maxHp,
          defeated: c.defeated,
        })),
        availableActions: activeCombatDoc.availableActions,
        roundCount: activeCombatDoc.rounds.length,
      }
    : null;

  const organizationRefs: IOrganizationRef[] = organizations.map((o) => ({
    name: o.name,
    type: o.type,
    status: o.status,
    description: o.description,
    goals: (o as { goals?: string }).goals || '',
    structure: (o as { structure?: string }).structure || '',
    dynamicStats: Object.fromEntries((o.dynamicStats || []).map((s) => [s.k, s.v])),
    memberCount: Array.isArray(o.memberIds) ? o.memberIds.length : 0,
  }));

  const continentsSkeleton = continents.map((c) => {
    return {
      id: c._id.toString(),
      name: c.name,
      terrainType: c.terrainType,
      climate: c.climate,
      dominantCulture: c.dominantCulture,
      area: c.area ?? 0,
      areaUnit: c.areaUnit,
      center: clampPoint(c.center as { x: number; y: number } | undefined),
      neighborIds: ((c as { neighborContinents?: Array<{ toString(): string }> }).neighborContinents ?? []).map((id) =>
        id.toString(),
      ),
    };
  });

  const director = playthrough.directorSettings ?? { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' };

  // ── Multiverse map + movement (new model) ──
  const protagonist = characters.find((c) => c.role === 'protagonist');
  const mapNodeContext = world.mapScale
    ? await buildMapNodeContext(
        playthrough.worldId.toString(),
        world.mapScale,
        playthrough.currentNodeId?.toString() ?? null,
        protagonist ? { movement: protagonist.movement } : undefined,
      )
    : { mapTree: { scale: undefined, nodes: [], currentNodeId: null } as IWorldSnapshot['mapTree'], movement: undefined };

  return {
    world: { name: world.name, genre: world.genre, description: world.description, totalArea, areaUnit, mapScale: world.mapScale },
    mapTree: mapNodeContext.mapTree,
    movement: mapNodeContext.movement,
    map: {
      continents: continentsSkeleton,
      currentContinent,
      currentRegion,
      adjacentRegions,
    },
    geography: {
      currentLocation: currentLocationNode,
      reachableLocations,
      nearbyLocations,
      undiscoveredCount,
    },
    characters: characterRefs,
    items: itemRefs,
    specialItems: specialItemRefs,
    organizations: organizationRefs,
    relationships: relationshipRefs,
    matureConsequences: consequenceRefs,
    activeCombat,
    templates: {
      resource: (world.resourceTemplates || []) as IWorldSnapshot['templates']['resource'],
      locationResource: ((world as { locationResourceTemplates?: IWorldSnapshot['templates']['locationResource'] }).locationResourceTemplates || []),
      specialItemCategories: specialItemTemplates.map((t) => ({
        category: t.category,
        description: t.description,
        fields: (t.fields || []).map((f) => ({
          name: f.name,
          type: f.type,
          ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
          ...(f.required ? { required: true } : {}),
        })),
      })),
    },
    arc: {
      currentArcId,
      chapterCount,
      recentChapters,
      bridgeChapter,
      previousArcSummaries: previousArcs.map((a) => ({ title: a.title, summary: a.summary, arcIndex: a.arcIndex })),
    },
    premise: playthrough.premise || undefined,
    directorSettings: { tone: director.tone, pacing: director.pacing, narrativeStyle: director.narrativeStyle },
    playerChoice,
    language,
    currentRegionId: regionDoc?._id.toString(),
  };
}