/**
 * Pure geometry helpers for the spatial map visualisation.
 *
 * The map frame is a 0..100 SVG viewBox. Normalised [0,1] coordinates are
 * projected into that frame with a padding, and node radius scales with the
 * square root of the area percentage (so visual area ∝ real area).
 */

export interface XY {
  x: number;
  y: number;
}

export interface Projected {
  cx: number;
  cy: number;
}

function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0.5;
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

/** Project a normalised [0,1] point into the 0..100 viewBox with padding. */
export function project(point: XY | undefined | null, pad = 10): Projected {
  const x = clamp01(point?.x ?? 0.5);
  const y = clamp01(point?.y ?? 0.5);
  const span = 100 - pad * 2;
  return { cx: pad + x * span, cy: pad + y * span };
}

/** Node radius from an area percentage (visual area ∝ real area). */
export function nodeRadius(areaPercent: number | undefined | null, maxR = 8, minR = 3): number {
  const a = Math.max(0, Math.min(100, areaPercent ?? 0));
  return minR + (maxR - minR) * Math.sqrt(a / 100);
}

/** Format an area value with its unit (empty string when unknown). */
export function formatArea(value: number | undefined | null, unit = 'km²'): string {
  if (value == null || Number.isNaN(value)) return '';
  return `${Math.round(value).toLocaleString('en-US')} ${unit}`;
}

/** Format an area percentage for display. */
export function formatPercent(areaPercent: number | undefined | null): string {
  if (areaPercent == null || Number.isNaN(areaPercent)) return '';
  const rounded = Math.round(areaPercent * 10) / 10;
  return `${rounded}%`;
}

const COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;
export type Compass = (typeof COMPASS)[number] | 'C';

/**
 * Compass direction of a point relative to the centre of its frame
 * (+x East, +y South). Returns 'C' when the point is at the centre.
 */
export function compassDirection(point: XY | undefined | null): Compass {
  const p = point ?? { x: 0.5, y: 0.5 };
  const dx = p.x - 0.5;
  const dy = p.y - 0.5;
  if (dx === 0 && dy === 0) return 'C';
  const angle = Math.atan2(dy, dx);
  const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return COMPASS[idx]!;
}