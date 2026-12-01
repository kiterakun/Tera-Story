/**
 * Radii tokens — DESIGN.md §1.4 (soft, 8 → 24).
 *
 * The old scale (4/6/8/12/16/pill) was dashboard-like; the new one is
 * deliberately rounder. The CSS variables are the runtime source of
 * truth; these constants mirror them.
 */

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof RADIUS;

/** Legacy alias tokens kept so old Tailwind classes keep resolving. */
export const LEGACY_RADIUS_ALIAS = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 24,
  full: 999,
} as const;