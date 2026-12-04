/**
 * Motion tokens — DESIGN.md §1.4.
 *
 * Scale: 160ms micro, 200ms base, 240ms panel.
 * Easing: `cubic-bezier(.22,.61,.36,1)` ("ease-out").
 *
 * Older tokens (120/320/500ms, spring) still exist in CSS with the same
 * names because components and tests reference them; new UI should use
 * the three durations below.
 */

export const MOTION_DURATION = {
  micro: 160,
  base: 200,
  panel: 240,
} as const;

export type MotionDurationToken = keyof typeof MOTION_DURATION;

export const MOTION_EASING = {
  easeOut: 'cubic-bezier(.22,.61,.36,1)',
  linear: 'linear',
} as const;

export type MotionEasingToken = keyof typeof MOTION_EASING;

/** Duration used for the hero entrance animation (`data-enter`). */
export const HERO_ENTER_MS = 320;

/** Interaction deltas from DESIGN.md §1.4 — hover lift, press sink. */
export const INTERACTION_DELTA = {
  buttonHoverPx: 1,
  cardHoverPx: 2,
  pressPx: 1,
} as const;