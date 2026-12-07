import type { IWorldSnapshot } from '../../types/agent.types';

/**
 * Short-lived in-memory cache for WorldSnapshots built for combat narration.
 *
 * Building a snapshot hits the DB many times and reads the whole current arc, so
 * rebuilding it on every combat round is wasteful. Combat is user-paced and the
 * world state is effectively frozen while an encounter is active (HP lives on the
 * encounter, not the snapshot), so a short TTL is safe: the key includes the
 * chapterId, so a new chapter simply misses and rebuilds.
 */
const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 200;

interface CacheEntry {
  snapshot: IWorldSnapshot;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function cacheKey(playthroughId: string, chapterId: string): string {
  return `${playthroughId}:${chapterId}`;
}

export function getCachedSnapshot(
  playthroughId: string,
  chapterId: string,
): IWorldSnapshot | undefined {
  const entry = cache.get(cacheKey(playthroughId, chapterId));
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(cacheKey(playthroughId, chapterId));
    return undefined;
  }
  return entry.snapshot;
}

export function setCachedSnapshot(
  playthroughId: string,
  chapterId: string,
  snapshot: IWorldSnapshot,
): void {
  const key = cacheKey(playthroughId, chapterId);
  // Evict the oldest entry (Map preserves insertion order) when at capacity.
  if (cache.size >= MAX_ENTRIES && !cache.has(key)) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { snapshot, expiresAt: Date.now() + TTL_MS });
}

export function invalidateSnapshot(playthroughId: string, chapterId: string): void {
  cache.delete(cacheKey(playthroughId, chapterId));
}

/** Test-only: clear the whole cache. */
export function clearSnapshotCache(): void {
  cache.clear();
}