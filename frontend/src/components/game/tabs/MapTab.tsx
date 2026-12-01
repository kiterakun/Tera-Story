import { useEffect, useState, useMemo } from 'react';
import { Compass, MapPin, Mountain, Globe } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getWorldMap } from '../../../services/mapApi';
import { useStoryStore } from '../../../stores/storyStore';
import { useMap } from '../../../hooks/useMap';
import { DynamicStatList } from '../../DynamicStatDisplay';
import { LocationCard, RegionGroup } from '../../map';
import type { useTranslation } from '../../../i18n';
import type { Location } from '../../../services/mapApi';

interface MapTabProps {
  playthroughId: string;
  t: ReturnType<typeof useTranslation>;
}

export function MapTab({ playthroughId, t }: MapTabProps) {
  const world = useStoryStore((state) => state.world);
  const navigate = useNavigate();
  const { currentContext, playthroughLocations, fetchCurrentLocation, fetchAllLocations, fetchTravelOptions } = useMap();

  const [continentMap, setContinentMap] = useState<Map<string, string>>(new Map());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  /** Travel destinations reachable from the current location. */
  const [destinations, setDestinations] = useState<Location[]>([]);

  // Load world map to get continent names
  useEffect(() => {
    if (world?._id) {
      getWorldMap(world._id)
        .then((data) => {
          if (data && data.continents) {
            const m = new Map<string, string>();
            data.continents.forEach((c) => {
              m.set(c._id, c.name);
            });
            setContinentMap(m);
          }
        })
        .catch((err) => console.error('Failed to load map data in MapTab:', err));
    }
  }, [world?._id]);

  // Load playthrough locations when this tab mounts
  useEffect(() => {
    fetchCurrentLocation(playthroughId);
    fetchAllLocations(playthroughId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playthroughId]);

  // Travel options: listing the destinations available from where the
  // player currently stands (endpoint already existed; nothing called it).
  useEffect(() => {
    const locationId = currentContext?.location?._id;
    if (!locationId || !world?._id) {
      setDestinations([]);
      return;
    }
    let cancelled = false;
    fetchTravelOptions(world._id, locationId, playthroughId)
      .then((data) => { if (!cancelled) setDestinations(data?.destinations ?? []); });
    return () => { cancelled = true; };
  }, [currentContext?.location?._id, world?._id, playthroughId, fetchTravelOptions]);

  const regions = useMemo(() => {
    const grouped = new Map<string, { regionName: string; continentName?: string; locations: Location[] }>();
    for (const loc of playthroughLocations) {
      const regionId = loc.region?._id ?? 'unknown';
      const existing = grouped.get(regionId);
      if (existing) {
        existing.locations.push(loc);
      } else {
        grouped.set(regionId, {
          regionName: loc.region?.name ?? t.map.unknownRegion,
          continentName: loc.region ? continentMap.get(loc.region.continentId) : undefined,
          locations: [loc],
        });
      }
    }
    return Array.from(grouped.values());
  }, [playthroughLocations, continentMap, t.map.unknownRegion]);

  return (
    <div className="space-y-4 ">
      {/* View Detailed Map Button */}
      <button
        type="button"
        onClick={() => navigate(`/playthroughs/${playthroughId}/map`)}
        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-accent text-accent-ink font-semibold text-sm transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Compass size={16} aria-hidden="true" />
        {t.map.viewDetailedMap}
      </button>

      {/* Travel destinations reachable from the current location */}
      {destinations.length > 0 && (
        <div>
          <h4 className="text-xs text-ink-2 uppercase tracking-wider mb-2">
            {t.map.connectedDestinations}
          </h4>
          <ul className="flex flex-wrap gap-1.5">
            {destinations.map((dest) => (
              <li
                key={dest._id}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs text-ink"
              >
                {dest.name}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Current Location */}
      {currentContext?.location ? (
        <div className="bg-accent-900/20 border border-accent-500/40 rounded-xl p-4">
          <div className="flex justify-between items-start gap-2 mb-2">
            <div className="flex items-center gap-2">
              <MapPin size={16} className="text-accent" aria-hidden="true" />
              <h4 className="font-display text-ink">{t.map.currentLocation}</h4>
            </div>
            {currentContext.region && (
              <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-ink">
                <span className="flex items-center gap-1">
                  <Mountain size={10} className="text-accent" aria-hidden="true" />
                  {currentContext.region.name}
                </span>
                <span className="text-accent-500/30" aria-hidden="true">|</span>
                <span className="flex items-center gap-1">
                  <Globe size={10} className="text-accent" aria-hidden="true" />
                  {currentContext.continent?.name || t.map.continent}
                </span>
              </div>
            )}
          </div>
          <h3 className="font-display text-lg text-ink-100">{currentContext.location.name}</h3>
          <p className="text-sm text-ink-2 mt-1">{currentContext.location.description}</p>
          {currentContext.location.dynamicStats && currentContext.location.dynamicStats.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5 mt-3">
              {currentContext.location.dynamicStats.map((stat, idx) => (
                <div key={idx} className="bg-surface-2 rounded px-2 py-1">
                  <DynamicStatList stats={[stat]} templates={world?.locationResourceTemplates} compact />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-ink-2 text-center py-4">{t.map.noLocation}</p>
      )}

      {/* Discovered Locations grouped by region */}
      {regions.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs text-ink-2 uppercase tracking-wider">
            {t.map.discoveredLocations}
          </h4>
          {regions.map((region) => (
            <RegionGroup
              key={region.regionName}
              regionName={region.regionName}
              continentName={region.continentName}
              locations={region.locations}
              expandedId={expandedId}
              onToggleLocation={setExpandedId}
              templates={world?.locationResourceTemplates}
            />
          ))}
        </div>
      )}

      {/* Hidden reference: LocationCard is exported but unused at this level;
          keeps the export in scope for downstream consumers. */}
      {void LocationCard}
    </div>
  );
}
