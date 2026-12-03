import { useEffect, useMemo, useState } from 'react';
import { getWorldMap } from '../services/mapApi';
import type { Location, MapData } from '../services/mapApi';
import { useMap } from './useMap';
import { useStoryStore } from '../stores/storyStore';
import { useTranslation } from '../i18n';

/** Shared empty list so a stable identity is returned when there is
 *  nothing to fetch (avoiding a new array per render). */
const EMPTY_DESTINATIONS: Location[] = [];

export type MapViewMode = 'standard' | '3level';

export interface HierarchicalContinent {
  continentId: string;
  continentName: string;
  continentDescription: string;
  climate: string;
  terrainType: string;
  regions: Array<{
    regionId: string;
    regionName: string;
    dangerLevel: number;
    locations: Location[];
  }>;
}

interface UseMapViewStateParams {
  worldId?: string;
  playthroughId?: string;
}

/**
 * useMapViewState — shared state for both map surfaces.
 *
 * The two surfaces are separate routes, so the hook never merges them:
 *
 * - world  (`worldId`):        world skeleton (`getWorldMap`). No current
 *                              location, no travel destinations — locations
 *                              are playthrough-scoped on the backend.
 * - playthrough (`playthroughId`): discovered locations + current location
 *                              context, plus the travel destinations that
 *                              become next chapter's `travelTo` choices.
 *
 * Travel options are fetched for BOTH surfaces' data path but only
 * *consumed* by the playthrough view: `fetchTravelOptions` needs a current
 * location, which only a playthrough has (RISK_REGISTER FE-09).
 */
export function useMapViewState({ worldId, playthroughId }: UseMapViewStateParams = {}) {
  const t = useTranslation();
  const world = useStoryStore((state) => state.world);
  const {
    currentContext,
    playthroughLocations,
    isLoading,
    error,
    fetchCurrentLocation,
    fetchAllLocations,
    fetchTravelOptions,
  } = useMap();

  const [mapData, setMapData] = useState<MapData | null>(null);
  const [isLoadingMap, setIsLoadingMap] = useState(!!worldId);
  const [mapError, setMapError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<MapViewMode>('standard');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  /** Travel destinations reachable from the current location (playthrough only). */
  const [travelDestinations, setTravelDestinations] = useState<Location[]>([]);
  const [isLoadingTravel, setIsLoadingTravel] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);

  // Initial playthrough fetch
  useEffect(() => {
    if (playthroughId) {
      fetchCurrentLocation(playthroughId);
      fetchAllLocations(playthroughId);
    }
  }, [playthroughId, fetchCurrentLocation, fetchAllLocations]);

  // Load world map in background for playthroughs (continent/region names)
  useEffect(() => {
    if (playthroughId && world?._id) {
      getWorldMap(world._id)
        .then(setMapData)
        .catch((err) => console.error('Failed to prefetch world map:', err));
    }
  }, [playthroughId, world?._id]);

  // World detail map fetch
  useEffect(() => {
    if (worldId) {
      // Guard against a slow response for a previous worldId overwriting the
      // current world's map after worldId changes.
      let cancelled = false;
      getWorldMap(worldId)
        .then((data) => {
          if (cancelled) return;
          setMapData(data);
          setIsLoadingMap(false);
        })
        .catch((err) => {
          if (cancelled) return;
          console.error('Failed to load world map:', err);
          setMapError(t.map.error);
          setIsLoadingMap(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [worldId, t.map.error]);

  // Travel options — only reachable when the playthrough has a current
  // location. The world map never calls this: there is no player position
  // in a world template (W4-S01 must-not-do: no travel on the world map).
  //
  // The early-exit branch must not call setState synchronously — an effect
  // that resets state on every run cascades renders. Instead the "nothing
  // to fetch" case is derived below from the inputs, so this effect only
  // ever transitions state from an async resolution.
  const travelKey = playthroughId && (currentContext?.location?._id ?? null) && (worldId ?? world?._id ?? null)
    ? `${worldId ?? world?._id ?? ''}|${currentContext?.location?._id ?? ''}|${playthroughId}`
    : null;

  useEffect(() => {
    if (!travelKey) return;
    const [ownerWorldId = '', locationId = '', ptId = ''] = travelKey.split('|');
    const tracker = { cancelled: false };
    // Loading is set inside the promise chain, not before it: a synchronous
    // setState in an effect body re-renders the whole page before the fetch
    // has even started.
    Promise.resolve()
      .then(() => {
        if (!tracker.cancelled) setIsLoadingTravel(true);
        return fetchTravelOptions(ownerWorldId, locationId, ptId);
      })
      .then((data) => {
        if (tracker.cancelled) return;
        setTravelDestinations(data?.destinations ?? []);
        setTravelError(null);
      })
      .catch(() => {
        if (tracker.cancelled) return;
        setTravelDestinations([]);
        setTravelError(t.map.travelError);
      })
      .finally(() => {
        if (!tracker.cancelled) setIsLoadingTravel(false);
      });
    return () => {
      tracker.cancelled = true;
    };
  }, [travelKey, worldId, world?._id, fetchTravelOptions, t.map.travelError]);

  // Derived "nothing to fetch" state — see the note above.
  const hasTravelContext = Boolean(travelKey);
  const travelDestinationsSafe = hasTravelContext ? travelDestinations : EMPTY_DESTINATIONS;
  const isLoadingTravelSafe = hasTravelContext ? isLoadingTravel : false;
  const travelErrorSafe = hasTravelContext ? travelError : null;

  // Group locations by region for the standard view
  const locationsByRegion = useMemo(() => {
    const grouped = new Map<string, { regionName: string; continentName?: string; dangerLevel?: number; locations: Location[] }>();
    for (const loc of playthroughLocations) {
      const regionId = loc.regionId;
      const existing = grouped.get(regionId);
      if (existing) {
        existing.locations.push(loc);
      } else {
        grouped.set(regionId, {
          regionName: loc.region?.name || t.map.unknownRegion,
          continentName: loc.region?.continentId ? undefined : undefined,
          dangerLevel: loc.region?.dangerLevel,
          locations: [loc],
        });
      }
    }
    return Array.from(grouped.entries());
  }, [playthroughLocations, t.map.unknownRegion]);

  // Group playthrough locations hierarchically (3-level view)
  const hierarchicalData = useMemo<HierarchicalContinent[]>(() => {
    if (!mapData || !mapData.continents) return [];
    const continentMap = new Map(mapData.continents.map((c) => [c._id, c]));
    const grouped = new Map<string, Map<string, { regionName: string; dangerLevel: number; locations: Location[] }>>();
    for (const loc of playthroughLocations) {
      if (!loc.region) continue;
      const continentId = loc.region.continentId;
      if (!grouped.has(continentId)) grouped.set(continentId, new Map());
      const regionGroup = grouped.get(continentId)!;
      if (!regionGroup.has(loc.region._id)) {
        regionGroup.set(loc.region._id, {
          regionName: loc.region.name,
          dangerLevel: loc.region.dangerLevel,
          locations: [],
        });
      }
      regionGroup.get(loc.region._id)!.locations.push(loc);
    }
    return Array.from(grouped.entries()).map(([continentId, regionsMap]) => {
      const continentInfo = continentMap.get(continentId);
      return {
        continentId,
        continentName: continentInfo?.name || t.map.unknownContinent,
        continentDescription: continentInfo?.description || '',
        climate: continentInfo?.climate || '',
        terrainType: continentInfo?.terrainType || '',
        regions: Array.from(regionsMap.entries()).map(([regionId, regionData]) => ({
          regionId,
          regionName: regionData.regionName,
          dangerLevel: regionData.dangerLevel,
          locations: regionData.locations,
        })),
      };
    });
  }, [mapData, playthroughLocations, t.map.unknownContinent]);

  const handleRetryMap = () => {
    if (!worldId) return;
    setIsLoadingMap(true);
    setMapError(null);
    getWorldMap(worldId)
      .then((data) => {
        setMapData(data);
        setIsLoadingMap(false);
      })
      .catch((err) => {
        console.error('Failed to load world map:', err);
        setMapError(t.map.error);
        setIsLoadingMap(false);
      });
  };

  const handleRetryPlaythrough = () => {
    if (!playthroughId) return;
    fetchCurrentLocation(playthroughId);
    fetchAllLocations(playthroughId);
  };

  return {
    mapData,
    isLoadingMap,
    mapError,
    handleRetryMap,
    currentContext,
    playthroughLocations,
    locationsByRegion,
    hierarchicalData,
    isLoading,
    error,
    handleRetryPlaythrough,
    viewMode,
    setViewMode,
    expandedId,
    setExpandedId,
    // Travel (playthrough surface only)
    travelDestinations: travelDestinationsSafe,
    isLoadingTravel: isLoadingTravelSafe,
    travelError: travelErrorSafe,
  };
}