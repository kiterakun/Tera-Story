/**
 * World tab contract shared by the shell's WorldContextBar and
 * WorldDetailPage's panels (W3-S03).
 *
 * Lives outside the component file so `react-refresh` keeps working: the
 * component file may only export components.
 */

// Characters and organizations belong to a playthrough, not to the world.
// They are shown inside the playthrough instead of as world-scoped tabs.
export type WorldTabId = 'overview' | 'worldMap' | 'playthroughs';

export const WORLD_TABS: readonly { id: WorldTabId; labelKey: string }[] = [
  { id: 'overview', labelKey: 'overview' },
  { id: 'worldMap', labelKey: 'worldMap' },
  { id: 'playthroughs', labelKey: 'playthroughs' },
];

/** Anchor id used by WorldContextBar's `#section-*` links. */
export function sectionId(tab: WorldTabId): string {
  return `section-${tab}`;
}

/** Reads the active tab from a router location hash (`#section-<id>`). */
export function tabFromHash(hash: string): WorldTabId {
  const raw = hash.replace('#section-', '');
  return WORLD_TABS.find((tb) => tb.id === raw)?.id ?? 'overview';
}