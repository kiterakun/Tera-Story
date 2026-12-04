import { describe, expect, it, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useMapViewState } from '../../hooks/useMapViewState';

vi.mock('../../services/mapApi', () => ({
  getWorldMap: vi.fn().mockResolvedValue({
    continents: [
      {
        _id: 'c1',
        name: 'Eldoria',
        description: 'A crystalline land.',
        climate: 'Temperate',
        dominantCulture: 'High Elves',
        terrainType: 'Mixed',
        regions: [
          {
            _id: 'r1',
            name: 'Silverleaf',
            description: 'A forest.',
            terrainType: 'Forest',
            dangerLevel: 2,
            resources: ['silver'],
          },
        ],
      },
    ],
    regions: [],
    locations: [],
  }),
  getTravelOptions: vi.fn().mockResolvedValue({
    currentLocation: { _id: 'l1', name: 'Bậc thềm đền' },
    destinations: [
      { _id: 'l2', name: 'Hành lang gỗ', type: 'dungeon', status: 'known' },
      { _id: 'l3', name: 'Giếng cũ', type: 'town', status: 'visited' },
    ],
  }),
}));

const mapMocks = vi.hoisted(() => ({
  fetchTravelOptions: vi.fn().mockResolvedValue({
    currentLocation: { _id: 'l1', name: 'Bậc thềm đền' },
    destinations: [
      { _id: 'l2', name: 'Hành lang gỗ', type: 'dungeon', status: 'known' },
      { _id: 'l3', name: 'Giếng cũ', type: 'town', status: 'visited' },
    ],
  }),
}));

/** Mutable so tests can drive the travel effect (currentContext changes). */
const mapState = vi.hoisted(() => ({
  currentContext: null as null | {
    location: { _id: string; name: string; description: string; type: string; status: string; regionId: string; connectedLocations: string[] };
    region: null;
    continent: null;
    connectedLocations: unknown[];
  },
  playthroughLocations: [] as unknown[],
}));

vi.mock('../../hooks/useMap', () => ({
  useMap: () => ({
    get currentContext() {
      return mapState.currentContext;
    },
    get playthroughLocations() {
      return mapState.playthroughLocations;
    },
    isLoading: false,
    error: null,
    fetchCurrentLocation: vi.fn(),
    fetchAllLocations: vi.fn(),
    fetchTravelOptions: mapMocks.fetchTravelOptions,
  }),
}));

const store = vi.hoisted(() => ({ world: { _id: 'w1' } }));

vi.mock('../../stores/storyStore', () => ({
  useStoryStore: (selector: (s: typeof store) => unknown) => selector(store),
}));

describe('useMapViewState', () => {
  it('exposes the initial view mode and locationsByRegion empty array', () => {
    const { result } = renderHook(() => useMapViewState({ playthroughId: 'p1' }));
    expect(result.current.viewMode).toBe('standard');
    expect(result.current.locationsByRegion).toEqual([]);
    expect(result.current.hierarchicalData).toEqual([]);
  });

  it('toggles view mode via setViewMode', () => {
    const { result } = renderHook(() => useMapViewState({ playthroughId: 'p1' }));
    act(() => result.current.setViewMode('3level'));
    expect(result.current.viewMode).toBe('3level');
  });

  it('fetches world map data on mount and exposes it', async () => {
    const { result } = renderHook(() => useMapViewState({ worldId: 'w1' }));
    await waitFor(() => expect(result.current.mapData).not.toBeNull(), { timeout: 3000 });
    expect(result.current.mapData?.continents?.[0]?.name).toBe('Eldoria');
  });

  // ── W4-S01: travel options are playthrough-only ─────────────────────

  it('calls fetchTravelOptions with the playthrough and current location', async () => {
    mapMocks.fetchTravelOptions.mockClear();
    mapState.currentContext = {
      location: {
        _id: 'l1',
        name: 'Bậc thềm đền',
        description: 'Ba bậc đá.',
        type: 'ruin',
        status: 'visited',
        regionId: 'r1',
        connectedLocations: ['l2', 'l3'],
      },
      region: null,
      continent: null,
      connectedLocations: [],
    };
    const { result } = renderHook(() => useMapViewState({ playthroughId: 'p1' }));
    await waitFor(() => expect(result.current.travelDestinations.length).toBe(2), { timeout: 3000 });
    expect(mapMocks.fetchTravelOptions).toHaveBeenCalledWith('w1', 'l1', 'p1');
    expect(result.current.isLoadingTravel).toBe(false);
    expect(result.current.travelError).toBeNull();
  });

  it('does NOT call fetchTravelOptions for the world map', () => {
    mapMocks.fetchTravelOptions.mockClear();
    mapState.currentContext = null;
    renderHook(() => useMapViewState({ worldId: 'w1' }));
    // The world map has no player position, so there is nothing to travel from.
    expect(mapMocks.fetchTravelOptions).not.toHaveBeenCalled();
  });

  it('reports a travel error instead of throwing', async () => {
    mapMocks.fetchTravelOptions.mockClear();
    mapMocks.fetchTravelOptions.mockRejectedValueOnce(new Error('nope'));
    mapState.currentContext = {
      location: {
        _id: 'l1',
        name: 'Bậc thềm đền',
        description: 'Ba bậc đá.',
        type: 'ruin',
        status: 'visited',
        regionId: 'r1',
        connectedLocations: [],
      },
      region: null,
      continent: null,
      connectedLocations: [],
    };
    const { result } = renderHook(() => useMapViewState({ playthroughId: 'p1' }));
    await waitFor(() => expect(result.current.travelError).not.toBeNull(), { timeout: 3000 });
    expect(result.current.travelDestinations).toEqual([]);
    mapMocks.fetchTravelOptions.mockReset();
    mapMocks.fetchTravelOptions.mockResolvedValue({
      currentLocation: { _id: 'l1', name: 'Bậc thềm đền' },
      destinations: [
        { _id: 'l2', name: 'Hành lang gỗ', type: 'dungeon', status: 'known' },
        { _id: 'l3', name: 'Giếng cũ', type: 'town', status: 'visited' },
      ],
    });
  });
});
