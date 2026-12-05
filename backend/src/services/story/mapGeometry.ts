import type { Types } from 'mongoose';

/**
 * Deterministic geometry helpers for the 4-level world map
 * (World > Continent > Region > Location).
 *
 * Area is stored directly as an estimated magnitude in the world's display
 * unit (`areaUnit`) at every level — there is no percentage. The map agent is
 * prompted to produce areas that roughly sum up the hierarchy (continents →
 * world, regions → continent, locations → region), but values are estimates,
 * not a normalised invariant.
 *
 * Positions are nested, normalised [0,1] coordinates within the parent frame.
 * Adjacency is stored as symmetric arrays (neighbour ids) at every level.
 */

export interface Point {
  x: number;
  y: number;
}

/** Clamp a coordinate into the [0,1] unit interval. */
export function clampUnit(value: number): number {
  if (Number.isNaN(value)) return 0.5;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

export function clampPoint(point: Point | undefined | null): Point {
  return {
    x: clampUnit(point?.x ?? 0.5),
    y: clampUnit(point?.y ?? 0.5),
  };
}

const COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;
export type Compass = (typeof COMPASS)[number];

/**
 * Compass direction from point a to point b in a [0,1] frame where
 * +x is East and +y is South (screen convention: y grows downward).
 */
export function directionBetween(a: Point, b: Point): Compass {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return 'E';
  const angle = Math.atan2(dy, dx); // -PI..PI, 0 = East, PI/2 = South
  const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return COMPASS[idx]!;
}

/** Normalised distance between two points in a [0,1] frame. */
export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Build an adjacency matrix from a node list and symmetric edge id arrays.
 * Returns a boolean matrix where `true` means the two nodes are neighbours.
 */
export function buildAdjacencyMatrix(
  nodeIds: string[],
  neighbors: Map<string, string[]>,
): boolean[][] {
  const index = new Map(nodeIds.map((id, i) => [id, i]));
  const matrix = nodeIds.map(() => nodeIds.map(() => false));
  for (const [id, list] of neighbors) {
    const i = index.get(id);
    if (i === undefined) continue;
    for (const other of list) {
      const j = index.get(other);
      if (j === undefined) continue;
      matrix[i]![j] = true;
      matrix[j]![i] = true;
    }
  }
  return matrix;
}

export interface InvariantIssue {
  level: string;
  message: string;
}

/**
 * Validate map invariants:
 *  - coordinates are within [0,1]
 *  - adjacency is symmetric
 */
export function validateMapInvariants(params: {
  points: Point[];
  edges: Array<{ from: string; to: string }>;
}): InvariantIssue[] {
  const issues: InvariantIssue[] = [];

  params.points.forEach((p, i) => {
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) {
      issues.push({ level: `point[${i}]`, message: `out of [0,1]: (${p.x}, ${p.y})` });
    }
  });

  const edgeSet = new Set(params.edges.map((e) => `${e.from}->${e.to}`));
  for (const e of params.edges) {
    if (!edgeSet.has(`${e.to}->${e.from}`)) {
      issues.push({ level: 'edge', message: `asymmetric: ${e.from}->${e.to}` });
    }
  }

  return issues;
}

/** Coerce an arbitrary id-ish value to a comparable string. */
export function idStr(id: Types.ObjectId | string): string {
  return id.toString();
}