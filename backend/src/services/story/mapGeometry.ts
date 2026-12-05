import type { Types } from 'mongoose';

/**
 * Deterministic geometry helpers for the 4-level world map
 * (World > Continent > Region > Location).
 *
 * Area is stored as a percentage at each level and converted to km² on demand:
 *   continentKm2 = worldKm2        × continent.areaPercent / 100
 *   regionKm2    = continentKm2    × region.areaPercent    / 100
 *   locationKm2  = regionKm2       × location.areaPercent  / 100
 *
 * Positions are nested, normalised [0,1] coordinates within the parent frame.
 * Adjacency is stored as symmetric arrays (neighbour ids) at every level.
 */

export interface Point {
  x: number;
  y: number;
}

/** Share of a parent's area, in the same unit as the parent. */
export function areaFromPercent(parentArea: number, areaPercent: number): number {
  return (parentArea * areaPercent) / 100;
}

export function continentAreaKm2(totalAreaKm2: number | undefined | null, areaPercent: number): number {
  return areaFromPercent(totalAreaKm2 ?? 0, areaPercent);
}

export function regionAreaKm2(
  totalAreaKm2: number | undefined | null,
  continentAreaPercent: number,
  regionAreaPercent: number,
): number {
  return areaFromPercent(continentAreaKm2(totalAreaKm2, continentAreaPercent), regionAreaPercent);
}

export function locationAreaKm2(
  totalAreaKm2: number | undefined | null,
  continentAreaPercent: number,
  regionAreaPercent: number,
  locationAreaPercent: number,
): number {
  return areaFromPercent(
    regionAreaKm2(totalAreaKm2, continentAreaPercent, regionAreaPercent),
    locationAreaPercent,
  );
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

/**
 * Rescale an array of percentages so they sum to exactly 100 (within tolerance).
 * Non-negative; all-zero input is distributed evenly.
 */
export function normalizePercents(values: number[]): number[] {
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const sum = clean.reduce((a, b) => a + b, 0);
  if (sum === 0) {
    const even = 100 / clean.length;
    return clean.map(() => even);
  }
  const scaled = clean.map((v) => (v / sum) * 100);
  // Correct rounding drift on the largest bucket.
  const rounded = scaled.map((v) => Math.round(v * 100) / 100);
  const drift = 100 - rounded.reduce((a, b) => a + b, 0);
  if (Math.abs(drift) > 0 && rounded.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i += 1) {
      if (rounded[i]! > rounded[maxIdx]!) maxIdx = i;
    }
    rounded[maxIdx] = Math.round((rounded[maxIdx]! + drift) * 100) / 100;
  }
  return rounded;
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
 *  - area percentages sum to ~100 at each level
 *  - coordinates are within [0,1]
 *  - adjacency is symmetric
 */
export function validateMapInvariants(params: {
  continentPercents: number[];
  regionPercentsByContinent: number[][];
  locationPercentsByRegion: number[][];
  points: Point[];
  edges: Array<{ from: string; to: string }>;
  tolerance?: number;
}): InvariantIssue[] {
  const issues: InvariantIssue[] = [];
  const tol = params.tolerance ?? 0.5;

  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  if (params.continentPercents.length > 0 && Math.abs(sum(params.continentPercents) - 100) > tol) {
    issues.push({ level: 'world', message: `continent areaPercent sum = ${sum(params.continentPercents)}` });
  }
  params.regionPercentsByContinent.forEach((pcts, i) => {
    if (pcts.length > 0 && Math.abs(sum(pcts) - 100) > tol) {
      issues.push({ level: `continent[${i}]`, message: `region areaPercent sum = ${sum(pcts)}` });
    }
  });
  params.locationPercentsByRegion.forEach((pcts, i) => {
    if (pcts.length > 0 && Math.abs(sum(pcts) - 100) > tol) {
      issues.push({ level: `region[${i}]`, message: `location areaPercent sum = ${sum(pcts)}` });
    }
  });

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