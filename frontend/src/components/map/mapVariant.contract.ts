/**
 * Map variant contract — the two map surfaces are DIFFERENT features,
 * never one component with a flag.
 *
 *  - `world`:  `/worlds/:worldId/map`  → "Bản đồ thế giới" — continents,
 *             regions and region *templates*. World-scoped data only:
 *             no current location, no travel destinations.
 *  - `playthrough`: `/playthroughs/:playthroughId/map` → "Bản đồ lượt chơi" —
 *             discovered locations, the player's current location and the
 *             travel destinations reachable from it.
 *
 * DESIGN.md §3 + W4-S01 must-not-do: never collapse the two routes into a
 * single route or a single label.
 */

export const MAP_VARIANT_WORLD = 'world' as const;
export const MAP_VARIANT_PLAYTHROUGH = 'playthrough' as const;

export type MapVariant = typeof MAP_VARIANT_WORLD | typeof MAP_VARIANT_PLAYTHROUGH;

/**
 * Resolve which map surface a set of URL params describes.
 *
 * `worldId` wins when both are present (the URL can only carry one, but a
 * defensive resolution keeps a page that renders under a world-matched route
 * from silently switching surfaces).
 */
export function resolveMapVariant(params: {
  worldId?: string;
  playthroughId?: string;
}): MapVariant | null {
  if (params.worldId) return MAP_VARIANT_WORLD;
  if (params.playthroughId) return MAP_VARIANT_PLAYTHROUGH;
  return null;
}