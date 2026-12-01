/**
 * Number formatting helpers.
 *
 * Machine-facing metrics (token counts, XP, leaderboard scores) must not
 * change with the UI language, so they use a fixed locale instead of
 * `Number.prototype.toLocaleString()` — the latter follows the process
 * default locale (`.` in vi-VN, `,` in en-US), which made the same
 * number render differently per language.
 */

/** Always `1,234`. Used for metrics shown in the reader/context rail. */
export function formatMetric(value: number): string {
  return value.toLocaleString('en-US');
}