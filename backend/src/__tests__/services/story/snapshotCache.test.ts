import {
  getCachedSnapshot,
  setCachedSnapshot,
  invalidateSnapshot,
  clearSnapshotCache,
} from '../../../services/story/snapshotCache';
import type { IWorldSnapshot } from '../../../types/agent.types';

function makeSnapshot(name: string): IWorldSnapshot {
  return {
    world: { name, genre: 'fantasy', description: 'd' },
    mapTree: { nodes: [], currentNodeId: null },
    characters: [],
    items: [],
    specialItems: [],
    organizations: [],
    relationships: [],
    matureConsequences: [],
    activeCombat: null,
    templates: { resource: [], locationResource: [], specialItemCategories: [] },
    arc: { chapterCount: 0, recentChapters: [], previousArcSummaries: [] },
    playerChoice: '',
    language: 'en',
  };
}

describe('snapshotCache', () => {
  beforeEach(() => clearSnapshotCache());

  it('returns undefined on a miss', () => {
    expect(getCachedSnapshot('p1', 'c1')).toBeUndefined();
  });

  it('stores and retrieves a snapshot by playthrough+chapter', () => {
    const snap = makeSnapshot('WorldA');
    setCachedSnapshot('p1', 'c1', snap);
    expect(getCachedSnapshot('p1', 'c1')).toBe(snap);
    // Different chapter key is a miss.
    expect(getCachedSnapshot('p1', 'c2')).toBeUndefined();
  });

  it('invalidates a specific entry', () => {
    setCachedSnapshot('p1', 'c1', makeSnapshot('WorldA'));
    invalidateSnapshot('p1', 'c1');
    expect(getCachedSnapshot('p1', 'c1')).toBeUndefined();
  });

  it('expires entries after the TTL', () => {
    vi.useFakeTimers();
    try {
      setCachedSnapshot('p1', 'c1', makeSnapshot('WorldA'));
      // Advance beyond the 5-minute TTL.
      vi.advanceTimersByTime(5 * 60 * 1000 + 1);
      expect(getCachedSnapshot('p1', 'c1')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});