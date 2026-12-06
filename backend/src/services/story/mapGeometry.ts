/**
 * Deterministic geometry helpers for the multiverse map (MapNode tree).
 *
 * Area is stored directly as an estimated magnitude in the node's display unit
 * (`areaUnit`). Positions are normalised [0,1] coordinates within the parent
 * frame; adjacency is stored as symmetric id arrays.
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