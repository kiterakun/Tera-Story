import type { IMovement } from '../../types/character.types';
import { clampPoint, distanceBetween, type Point } from './mapGeometry';

/**
 * Weighted movement graph for the multiverse map (any tier).
 *
 * A node can be reached from any other node (child, parent, sibling, ancestor)
 * as long as the accumulated travel cost stays within the character's movement
 * range. Costs are in kilometres so every movement unit is comparable.
 *
 * Edge cost (`weightKm`) resolution order:
 *   1. explicit per-edge override (`edgeMeta[id].weightKm`) — set by mapAgent/user
 *   2. heuristic from area (radius ≈ √(area/π)) + normalised [0,1] distance
 *
 * Portal / teleport edges are gated: they are only traversable when the
 * character's movement mode is teleport/portal/custom (and any extra condition
 * is satisfied). This encodes "travel between worlds needs a special event".
 */

export interface MovementNode {
  id: string;
  name?: string;
  tierType: string;
  level: number;
  /** Parent node id (null for the top tier). Used to tell "within parent" from "outer space". */
  parentId?: string | null;
  pos: Point;
  area?: number;
  areaUnit?: string;
  connectedNodeIds: string[];
  /** Per-edge metadata keyed by the neighbour id. */
  edgeMeta?: Record<string, { weightKm?: number; portal?: boolean }>;
}

export type MovementGraph = Map<string, MovementNode>;

export interface ReachEntry {
  costKm: number;
  prevId: string | null;
}

// ── Unit conversion ────────────────────────────────────────────────────────

/** Convert a movement range in `unit` to kilometres. `range === 0` → Infinity. */
export function toKm(range: number, unit: IMovement['unit']): number {
  if (range === 0) return Infinity;
  switch (unit) {
    case 'm':
      return range / 1000;
    case 'km':
      return range;
    case 'thiên lý':
      return range * 500;
    case 'dặm':
      return range * 1.609344;
    case 'AU':
      return range * 149_597_870.7;
    case 'năm ánh sáng':
      return range * 9.4607e12;
    case 'vũ trụ':
      return Infinity;
    case 'custom':
      return range; // assumed already expressed in km
    default:
      return range;
  }
}

/** Convert an area expressed in `unit` to km². */
export function areaUnitToKm2(area: number, unit?: string): number {
  switch (unit) {
    case 'ha':
      return area * 0.01;
    case 'm²':
      return area * 1e-6;
    case 'nghìn km²':
      return area * 1e3;
    case 'triệu km²':
      return area * 1e6;
    case 'tỷ km²':
      return area * 1e9;
    case 'AU':
      return area * Math.pow(149_597_870.7, 2);
    case 'năm ánh sáng':
      return area * Math.pow(9.4607e12, 2);
    case 'km²':
    default:
      return area;
  }
}

/** Approximate radius (km) of a node from its area. 0 when area is unknown. */
export function nodeRadiusKm(area?: number, areaUnit?: string): number {
  if (!area || area <= 0) return 0;
  const km2 = areaUnitToKm2(area, areaUnit);
  return Math.sqrt(km2 / Math.PI);
}

// ── Edge cost & gating ─────────────────────────────────────────────────────

function edgeMeta(a: MovementNode, bId: string): { weightKm?: number; portal?: boolean } | undefined {
  return a.edgeMeta?.[bId] ?? undefined;
}

/** Tiers at planet scale or above — travel between separate branches is outer space. */
const HIGH_TIERS = new Set(['planet', 'super-continent', 'world', 'multiverse']);
/** Effective cost (km) to cross outer space — only range-0 / teleport can bridge it. */
const SPACE_KM = 1e15;
const CENTER: Point = { x: 0.5, y: 0.5 };

/** Estimated travel cost in km between two nodes. */
export function weightKm(a: MovementNode, b: MovementNode): number {
  const override = edgeMeta(a, b.id)?.weightKm ?? edgeMeta(b, a.id)?.weightKm;
  if (typeof override === 'number' && override >= 0) return override;

  // Portal edges are intentional shortcuts (gates between worlds/branches):
  // crossing one costs ~nothing once the mode gate in edgeAllowed passes.
  // Without this they fell through to the SPACE_KM branch below and even a
  // finite-range teleporter could never use them.
  const meta = edgeMeta(a, b.id) ?? edgeMeta(b, a.id);
  if (meta?.portal) return 0.001;

  // Parent → child (or child → parent): moving WITHIN the parent, so the cost is
  // the child's offset in the parent frame scaled by the parent's radius.
  if (a.parentId === b.id) return withinParentCost(b, a);
  if (b.parentId === a.id) return withinParentCost(a, b);

  // Any edge that is not parent/child and touches a planet-scale tier crosses
  // outer space (e.g. planet ↔ planet, or a region on another planet).
  if (HIGH_TIERS.has(a.tierType) || HIGH_TIERS.has(b.tierType)) return SPACE_KM;

  // Low-tier nodes in different branches (e.g. regions on different planets)
  // are also separated by space.
  if (a.parentId !== b.parentId) return SPACE_KM;

  // Same-tier low nodes (region/location) that share a parent are neighbours.
  const ra = nodeRadiusKm(a.area, a.areaUnit);
  const rb = nodeRadiusKm(b.area, b.areaUnit);
  const d = distanceBetween(a.pos, b.pos); // 0..~1.414
  const scale = Math.max(ra, rb, 1);
  return Math.max(d * scale, ra + rb, 0.001);
}

/** Cost of moving from a parent to its child (child.pos is in the parent frame). */
function withinParentCost(parent: MovementNode, child: MovementNode): number {
  const pr = nodeRadiusKm(parent.area, parent.areaUnit);
  const d = distanceBetween(CENTER, child.pos);
  return Math.max(d * Math.max(pr, 1), 0.001);
}

/** True when the character may traverse the edge a→b. */
export function edgeAllowed(
  a: MovementNode,
  b: MovementNode,
  movement: IMovement,
  conditionsSatisfied = true,
): boolean {
  const meta = edgeMeta(a, b.id) ?? edgeMeta(b, a.id);
  if (meta?.portal) {
    const specialMode =
      movement.mode === 'teleport' || movement.mode === 'portal' || movement.mode === 'custom';
    return specialMode && conditionsSatisfied;
  }
  return true;
}

// ── Dijkstra ───────────────────────────────────────────────────────────────

/** Minimal binary min-heap keyed by cost. */
class MinHeap<T> {
  private items: Array<{ cost: number; value: T }> = [];

  get size(): number {
    return this.items.length;
  }

  push(cost: number, value: T): void {
    this.items.push({ cost, value });
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p]!.cost <= this.items[i]!.cost) break;
      [this.items[p], this.items[i]] = [this.items[i]!, this.items[p]!];
      i = p;
    }
  }

  pop(): { cost: number; value: T } | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0]!;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < this.items.length && this.items[l]!.cost < this.items[smallest]!.cost) smallest = l;
        if (r < this.items.length && this.items[r]!.cost < this.items[smallest]!.cost) smallest = r;
        if (smallest === i) break;
        [this.items[i], this.items[smallest]] = [this.items[smallest]!, this.items[i]!];
        i = smallest;
      }
    }
    return top;
  }
}

export interface ReachableOptions {
  /** Extra condition gate for portal/teleport edges (default true). */
  conditionsSatisfied?: boolean;
}

/**
 * Dijkstra over the movement graph from `startId`, bounded by the character's
 * movement range. Returns every reachable node with its cost (km) and the
 * previous node on the cheapest path (for reconstructing the route).
 *
 * `movement.range === 0` (or unit 'vũ trụ') → unlimited within the graph.
 */
export function reachableWithin(
  startId: string,
  movement: IMovement,
  graph: MovementGraph,
  options: ReachableOptions = {},
): Map<string, ReachEntry> {
  const conditionsSatisfied = options.conditionsSatisfied ?? true;
  const maxCost = toKm(movement.range, movement.unit);
  const costPerKm = movement.costPerKm && movement.costPerKm > 0 ? movement.costPerKm : 1;

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const result = new Map<string, ReachEntry>();
  const heap = new MinHeap<string>();

  dist.set(startId, 0);
  prev.set(startId, null);
  heap.push(0, startId);

  while (heap.size > 0) {
    const top = heap.pop()!;
    const u = top.value;
    const d = top.cost;
    if (d > (dist.get(u) ?? Infinity)) continue; // stale heap entry

    result.set(u, { costKm: d, prevId: prev.get(u) ?? null });

    const node = graph.get(u);
    if (!node) continue;

    for (const vId of node.connectedNodeIds) {
      const v = graph.get(vId);
      if (!v) continue;
      if (!edgeAllowed(node, v, movement, conditionsSatisfied)) continue;

      const w = weightKm(node, v) * costPerKm;
      const nd = d + w;
      if (nd > maxCost) continue; // out of range — prune
      if (nd < (dist.get(vId) ?? Infinity)) {
        dist.set(vId, nd);
        prev.set(vId, u);
        heap.push(nd, vId);
      }
    }
  }

  return result;
}

/** Reconstruct the node-id path from `startId` to `endId` using a reach map. */
export function reconstructPath(
  reach: Map<string, ReachEntry>,
  startId: string,
  endId: string,
): string[] {
  if (!reach.has(endId)) return [];
  const path: string[] = [];
  let cur: string | null = endId;
  let guard = 0;
  while (cur !== null && guard < 10_000) {
    path.push(cur);
    if (cur === startId) break;
    cur = reach.get(cur)?.prevId ?? null;
    guard += 1;
  }
  return path.reverse();
}

// ── Graph construction from MapNode documents ──────────────────────────────

/** Structural minimum of a MapNode document needed to build the graph. */
export interface MovementNodeDocLike {
  _id: { toString(): string };
  parentId?: { toString(): string } | null;
  level: number;
  tierType: string;
  name?: string;
  pos?: Point;
  area?: number;
  areaUnit?: string;
  connectedNodeIds?: Array<{ toString(): string }>;
  portalEdgeIds?: Array<{ toString(): string }>;
}

/** Convert one MapNode document into a movement node (portal edges flagged). */
export function toMovementNode(n: MovementNodeDocLike): MovementNode {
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

/** Build the full movement graph from MapNode documents (already scope-filtered). */
export function buildMovementGraph(docs: MovementNodeDocLike[]): MovementGraph {
  const graph: MovementGraph = new Map();
  for (const n of docs) graph.set(n._id.toString(), toMovementNode(n));
  return graph;
}