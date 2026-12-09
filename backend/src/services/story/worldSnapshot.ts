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
import { MapNode, visibleMapNodeFilter } from '../../models/MapNode';
import { Echo } from '../../models/Echo';
import type {
  IWorldSnapshot,
  IMapNodeRef,
  IStatRef,
  IReachableNode,
  ICharacterRef,
  IEntityRef,
  IRelationshipRef,
  IConsequenceSeedRef,
  ICombatRef,
  IOrganizationRef,
  IChapterChoiceRef,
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
  /** Arc this snapshot is for (the generation's own arc). Defaults to the active arc. */
  arcId?: string;
  /** Global index of the chapter being generated (opening-phase directives). */
  chapterIndex?: number;
  /** The picked choice resolved structurally by the caller (generation state);
   *  when omitted, resolved here by exact-text match on the previous chapter. */
  chosenChoice?: { type?: 'continue' | 'new_arc' | 'custom'; travelTo?: string; travelMode?: string };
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
  portalEdgeIds?: Array<{ toString(): string }>;
  mandatory?: Record<string, unknown>;
  dynamicStats?: Array<{ k: string; v: string | number | boolean; t?: string; maxV?: number; children?: unknown }>;
};

/** Convert raw dynamicStats into structured refs (keeps pool max + object children). */
function toStatRefs(
  stats: ReadonlyArray<{ k: string; v: string | number | boolean; t?: string; maxV?: number; children?: unknown }> | undefined,
): IStatRef[] {
  return (stats ?? []).map((s) => ({
    k: s.k,
    v: s.v,
    t: s.t ?? 'number',
    ...(typeof s.maxV === 'number' ? { maxV: s.maxV } : {}),
    ...(Array.isArray(s.children) && s.children.length > 0
      ? { children: toStatRefs(s.children as Array<{ k: string; v: string | number | boolean; t?: string; maxV?: number; children?: unknown }>) }
      : {}),
  }));
}

/** Normalize chapter choices for the snapshot (drop null travel fields). */
function toChoiceRefs(
  choices: ReadonlyArray<{ text: string; type: string; travelTo?: string | null; travelMode?: string | null }> | undefined,
): IChapterChoiceRef[] | undefined {
  if (!choices || choices.length === 0) return undefined;
  return choices.map((c) => ({
    text: c.text,
    type: c.type as IChapterChoiceRef['type'],
    ...(c.travelTo ? { travelTo: c.travelTo } : {}),
    ...(c.travelMode ? { travelMode: c.travelMode } : {}),
  }));
}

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
    portalEdgeIds: (n.portalEdgeIds ?? []).map((id) => id.toString()),
    mandatory: n.mandatory,
    dynamicStats: toStatRefs(n.dynamicStats),
  };
}

function toMovementNode(n: MapNodeDoc): MovementNode {
  const portalSet = new Set((n.portalEdgeIds ?? []).map((id) => id.toString()));
  const edgeMeta: Record<string, { portal?: boolean }> = {};
  for (const id of n.connectedNodeIds ?? []) {
    const key = id.toString();
    if (portalSet.has(key)) edgeMeta[key] = { portal: true };
  }
  return {
    id: n._id.toString(),
    name: n.name,
    tierType: n.tierType,
    level: n.level,
    parentId: n.parentId ? n.parentId.toString() : null,
    pos: clampPoint(n.pos),
    area: n.area,
    areaUnit: n.areaUnit,
    connectedNodeIds: (n.connectedNodeIds ?? []).map((id) => id.toString()),
    edgeMeta,
  };
}

/**
 * Build the multiverse map + movement context from MapNode documents.
 * Returns the `mapTree` skeleton and the protagonist's reachable nodes.
 */
async function buildMapNodeContext(
  worldId: string,
  scale: string,
  currentNodeId: string | null | undefined,
  protagonist: { movement?: IMovement } | undefined,
  playthroughId: string | null,
): Promise<{ mapTree: IWorldSnapshot['mapTree']; movement?: IWorldSnapshot['movement'] }> {
  // World-level nodes plus THIS playthrough's own nodes only — other
  // playthroughs' nodes in the same world must not leak into the snapshot.
  const nodes = (await MapNode.find(visibleMapNodeFilter(worldId, playthroughId)).lean()) as unknown as MapNodeDoc[];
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
          // Positions are normalised per-parent-frame — a compass direction is
          // only meaningful between same-parent nodes; blank otherwise.
          direction: target.parentId === cur.parentId ? directionBetween(cur.pos, target.pos) : '',
          path,
        };
      })
      .sort((a, b) => a.costKm - b.costKm);
  }

  return {
    mapTree,
    movement: {
      mode: move.mode,
      range: move.range,
      unit: move.unit,
      ...(move.costPerKm !== undefined ? { costPerKm: move.costPerKm } : {}),
      ...(move.conditions ? { conditions: move.conditions } : {}),
      reachable,
    },
  };
}

/**
 * Assemble the deterministic WorldSnapshot shared by the context agent and both
 * writer passes. The map is the multi-tier MapNode tree plus movement reachability.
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
    organizations,
  ] = await Promise.all([
    Character.find({ playthroughId, archivedAt: null }).lean(),
    Item.find({ playthroughId, archivedAt: null }).lean(),
    SpecialItem.find({ playthroughId, archivedAt: null }).lean(),
    SpecialItemTemplate.find({ worldId: playthrough.worldId }).lean(),
    Relationship.find({ playthroughId }).lean(),
    ConsequenceSeed.find({ playthroughId, activated: false }).lean(),
    CombatEncounter.findOne({ playthroughId, status: 'active' }).sort({ createdAt: -1 }).lean(),
    Organization.find({ playthroughId, archivedAt: null }).lean(),
  ]);

  // ── Chapters / arcs ────────────────────────────────────────────────────
  let recentChapters: IWorldSnapshot['arc']['recentChapters'] = [];
  // Honour THIS generation's arc when given — re-deriving "the active arc"
  // can silently switch arcs mid-generation (e.g. summarizeArc just opened a
  // new one) and erase the current arc's recent chapters from the prompt.
  const arcDoc = params.arcId
    ? await Arc.findOne({ _id: params.arcId, playthroughId }).select('_id arcIndex').lean()
    : await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 }).select('_id arcIndex').lean();
  const currentArcId: string | undefined = arcDoc?._id.toString();
  // Only COMPLETED chapters are story context. The current chapter's empty
  // placeholder (created before the snapshot) and any failed placeholders
  // must not leak in — they would suppress the bridge chapter at arc starts
  // and pollute every later prompt.
  if (currentArcId) {
    if (recentChapterLimit) {
      recentChapters = await Chapter.find({ arcId: currentArcId, status: 'completed' })
        .sort({ chapterIndex: -1 })
        .limit(recentChapterLimit)
        .select('content chapterIndex choices')
        .lean();
      recentChapters.reverse();
    } else {
      recentChapters = await Chapter.find({ arcId: currentArcId, status: 'completed' })
        .sort({ chapterIndex: 1 })
        .select('content chapterIndex choices')
        .lean();
    }
  }

  // Normalize choices (strip null travel fields) for a clean persisted snapshot.
  recentChapters = recentChapters.map((ch) => ({ ...ch, choices: toChoiceRefs(ch.choices) }));

  let bridgeChapter: IWorldSnapshot['arc']['bridgeChapter'] = null;
  if (recentChapters.length === 0) {
    // Bridge from the arc immediately BEFORE this one (not merely the latest
    // completed arc, which could be this arc itself in odd states).
    const prevArcQuery = Arc.findOne({
      playthroughId,
      status: 'completed',
      ...(arcDoc ? { arcIndex: { $lt: arcDoc.arcIndex } } : {}),
    }).sort({ arcIndex: -1 });
    const prevArc = await prevArcQuery.select('_id').lean();
    if (prevArc) {
      const bridge = await Chapter.findOne({ arcId: prevArc._id, status: 'completed' })
        .sort({ chapterIndex: -1 })
        .select('content chapterIndex choices')
        .lean();
      if (bridge) {
        bridgeChapter = { content: bridge.content ?? '', chapterIndex: bridge.chapterIndex, choices: toChoiceRefs(bridge.choices) };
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
    ...((c as { significance?: 'key' | 'supporting' }).significance
      ? { significance: (c as { significance?: 'key' | 'supporting' }).significance }
      : {}),
    status: (c as { status?: string }).status ?? 'active',
    description: c.description,
    dynamicStats: toStatRefs(c.dynamicStats),
    ...((c as { movement?: IMovement }).movement ? { movement: (c as { movement?: IMovement }).movement } : {}),
    background: (c as { background?: string }).background || '',
    personality: (c as { personality?: string }).personality || '',
    goals: (c as { goals?: string }).goals || '',
    appearance: (c as { appearance?: string }).appearance || '',
  }));

  const itemRefs: IEntityRef[] = items.map((i) => ({
    name: i.name,
    rarity: i.rarity ?? 'common',
    status: (i as { status?: string }).status ?? 'active',
    description: (i as { description?: string }).description || undefined,
    properties: (i as { properties?: Record<string, unknown> }).properties || undefined,
  }));
  const specialItemRefs: IEntityRef[] = specialItems.map((si) => ({
    name: si.name,
    rarity: si.rarity ?? 'common',
    status: (si as { status?: string }).status ?? 'active',
    category: si.category,
    description: (si as { description?: string }).description || undefined,
    customFields: (si as { customFields?: Record<string, unknown> }).customFields || undefined,
  }));

  // Name lookup including archived/deleted characters — relationships and
  // memberships pointing at them previously rendered as "Unknown".
  const referencedIds = new Set<string>();
  for (const r of relationships) {
    referencedIds.add(r.characterA.toString());
    referencedIds.add(r.characterB.toString());
  }
  for (const o of organizations) {
    for (const m of (o.memberIds as Array<{ toString(): string }> | undefined) ?? []) {
      referencedIds.add(m.toString());
    }
  }
  const nameById = new Map<string, string>(characters.map((c) => [c._id.toString(), c.name]));
  const missingIds = [...referencedIds].filter((id) => !nameById.has(id));
  if (missingIds.length > 0) {
    const archivedChars = await Character.find({
      _id: { $in: missingIds },
      archivedAt: { $ne: null },
    })
      .select('name')
      .lean();
    for (const c of archivedChars) nameById.set(c._id.toString(), c.name);
  }

  const relationshipRefs: IRelationshipRef[] = relationships.map((r) => ({
    characterA: nameById.get(r.characterA.toString()) || 'Unknown',
    characterB: nameById.get(r.characterB.toString()) || 'Unknown',
    type: r.type,
    intensity: r.intensity,
    ...((r as { lastReason?: string }).lastReason ? { reason: (r as { lastReason?: string }).lastReason } : {}),
  }));

  // Completed chapters only: the current chapter's placeholder (and any
  // failed ones) must not count toward consequence maturity delays.
  const chapterCount = await Chapter.countDocuments({ playthroughId, status: 'completed' });

  // Pending echoes: advance due planted echoes to 'approaching', then load
  // the unresolved set into the snapshot so context/writer can weave them
  // in and resolve them in-story (previously echoes never re-entered the
  // story at all).
  await Echo.updateMany(
    { playthroughId, status: 'planted', targetChapterIndex: { $lte: chapterCount } },
    { $set: { status: 'approaching' } },
  );
  // Expire long-overdue echoes so they stop occupying prompt slots forever.
  await Echo.updateMany(
    { playthroughId, status: { $in: ['planted', 'approaching'] }, targetChapterIndex: { $lt: chapterCount - 15 } },
    { $set: { status: 'expired' } },
  );
  const pendingEchoDocs = await Echo.find({ playthroughId, status: { $in: ['planted', 'approaching'] } })
    .sort({ targetChapterIndex: 1 })
    .limit(10)
    .lean();
  const pendingEchoes = pendingEchoDocs.map((e) => ({
    id: e._id.toString(),
    description: e.description,
    type: e.type,
    targetChapterIndex: e.targetChapterIndex,
    triggerChapterIndex: e.triggerChapterIndex,
  }));
  // Maturity window: due seeds surface for 10 chapters, then expire from
  // the prompt instead of being re-pumped forever when never activated.
  const MATURE_WINDOW = 10;
  const matureSeeds = allConsequences.filter(
    (s) =>
      chapterCount >= s.triggerChapterIndex + s.minChapterDelay &&
      chapterCount <= s.triggerChapterIndex + s.minChapterDelay + MATURE_WINDOW,
  );
  const consequenceRefs: IConsequenceSeedRef[] = matureSeeds.map((s) => ({
    id: s._id.toString(),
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
    dynamicStats: toStatRefs(o.dynamicStats || []),
    memberCount: Array.isArray(o.memberIds) ? o.memberIds.length : 0,
    memberNames: ((o.memberIds as Array<{ toString(): string }> | undefined) ?? [])
      .map((id) => nameById.get(id.toString()))
      .filter((n): n is string => Boolean(n)),
  }));

  // ── Chosen choice (continuity anchor) ────────────────────────────────────
  // The structured choice stored on the generation state wins; legacy states
  // without it fall back to an exact-text match on the latest completed
  // chapter before this one. Agents need the TYPE/travel, not just the text,
  // to open the chapter by enacting this exact action (incl. arc transitions).
  let chosenChoice: IWorldSnapshot['chosenChoice'];
  if (params.chosenChoice?.type) {
    chosenChoice = {
      text: playerChoice,
      type: params.chosenChoice.type,
      ...(params.chosenChoice.travelTo ? { travelTo: params.chosenChoice.travelTo } : {}),
      ...(params.chosenChoice.travelMode ? { travelMode: params.chosenChoice.travelMode } : {}),
    };
  } else if (playerChoice) {
    const nextIndex = params.chapterIndex ?? chapterCount;
    const prevChapter = await Chapter.findOne({
      playthroughId,
      status: 'completed',
      chapterIndex: { $lt: nextIndex },
    })
      .sort({ chapterIndex: -1 })
      .select('choices')
      .lean();
    const matched = prevChapter?.choices?.find((c) => c.text === playerChoice);
    if (matched) {
      chosenChoice = {
        text: matched.text,
        type: matched.type,
        ...(matched.travelTo ? { travelTo: matched.travelTo } : {}),
        ...(matched.travelMode ? { travelMode: matched.travelMode } : {}),
      };
    }
  }

  const director = playthrough.directorSettings ?? { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' };

  // ── Multiverse map + movement ──
  const protagonist = characters.find((c) => c.role === 'protagonist');
  const mapNodeContext = await buildMapNodeContext(
    playthrough.worldId.toString(),
    world.mapScale,
    playthrough.currentNodeId?.toString() ?? null,
    protagonist ? { movement: protagonist.movement } : undefined,
    playthroughId,
  );

  return {
    world: { name: world.name, genre: world.genre, description: world.description, totalArea, areaUnit, mapScale: world.mapScale },
    mapTree: mapNodeContext.mapTree,
    movement: mapNodeContext.movement,
    travelStatus: playthrough.travelStatus
      ? {
          fromNodeId: playthrough.travelStatus.fromNodeId.toString(),
          toNodeId: playthrough.travelStatus.toNodeId.toString(),
          mode: playthrough.travelStatus.mode,
        }
      : null,
    characters: characterRefs,
    items: itemRefs,
    specialItems: specialItemRefs,
    organizations: organizationRefs,
    relationships: relationshipRefs,
    matureConsequences: consequenceRefs,
    pendingEchoes,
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
      organizations: ((world.organizationTemplates || []) as Array<{ type: string; description?: string; defaultStats?: IWorldSnapshot['templates']['organizations'][number]['defaultStats'] }>).map((t) => ({
        type: t.type,
        description: t.description,
        defaultStats: t.defaultStats ?? [],
      })),
    },
    arc: {
      currentArcId,
      chapterCount,
      nextChapterIndex: params.chapterIndex ?? chapterCount,
      recentChapters,
      bridgeChapter,
      previousArcSummaries: previousArcs.map((a) => ({ title: a.title, summary: a.summary, arcIndex: a.arcIndex })),
    },
    premise: playthrough.premise || undefined,
    directorSettings: { tone: director.tone, pacing: director.pacing, narrativeStyle: director.narrativeStyle },
    playerChoice,
    ...(chosenChoice ? { chosenChoice } : {}),
    language,
  };
}