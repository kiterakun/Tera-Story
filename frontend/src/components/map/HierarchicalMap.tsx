import { useTranslation } from '../../i18n';
import { Globe, Mountain, MapPin, Crosshair } from 'lucide-react';
import { regionDangerChip } from './locationStyles';
import type { Location } from '../../services/mapApi';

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

interface HierarchicalMapProps {
  data: HierarchicalContinent[];
  currentLocationId?: string;
}

/**
 * HierarchicalMap — continent → region → location, for the
 * **playthrough** map's 3-level view mode.
 *
 * W4-S01: restyled onto soft-material tokens. `currentLocationId` marks the
 * player's position; every location shown here has already been discovered
 * inside this playthrough.
 */
export function HierarchicalMap({ data, currentLocationId }: HierarchicalMapProps) {
  const t = useTranslation();

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-ink-2 bg-surface-2/40 border border-dashed border-line rounded-xl">
        <Globe size={48} className="text-ink-2 mb-3" aria-hidden="true" />
        <p className="text-sm font-medium">{t.map.noDiscoveredLands}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in">
      {data.map((continent) => (
        <article
          key={continent.continentId}
          aria-labelledby={`continent-${continent.continentId}-h-title`}
          className="bg-surface border border-line rounded-xl overflow-hidden"
        >
          <header className="bg-surface-2 px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <Globe className="text-accent shrink-0" size={18} aria-hidden="true" />
              <h2
                id={`continent-${continent.continentId}-h-title`}
                className="text-base sm:text-lg font-display text-ink"
              >
                {continent.continentName}
              </h2>
            </div>
            {continent.climate && (
              <span className="text-[10px] bg-surface border border-line text-ink-2 px-2.5 py-0.5 rounded-full font-medium capitalize">
                {continent.climate}
              </span>
            )}
          </header>

          <div className="p-5 sm:p-6 space-y-6">
            {continent.regions.map((region) => (
              <section
                key={region.regionId}
                aria-labelledby={`region-${region.regionId}-h-title`}
                className="border border-line rounded-xl bg-surface-2/30 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
                  <div className="flex items-center gap-2">
                    <Mountain className="text-ink-2 shrink-0" size={15} aria-hidden="true" />
                    <h3
                      id={`region-${region.regionId}-h-title`}
                      className="font-semibold text-ink text-sm"
                    >
                      {region.regionName}
                    </h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${regionDangerChip(region.dangerLevel)}`}
                  >
                    {t.map.dangerLabel.replace('{level}', String(region.dangerLevel))}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {region.locations.map((loc) => {
                    const isCurrent = loc._id === currentLocationId;
                    return (
                      <div
                        key={loc._id}
                        className={`p-4 rounded-xl border transition-colors duration-fast ease-standard ${
                          isCurrent
                            ? 'bg-accent-soft border-accent/50'
                            : 'bg-surface border-line hover:border-ink-2'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {isCurrent ? (
                              <Crosshair className="text-accent shrink-0" size={14} aria-hidden="true" />
                            ) : (
                              <MapPin className="text-ink-2 shrink-0" size={14} aria-hidden="true" />
                            )}
                            <h4 className="font-semibold text-ink text-xs sm:text-sm truncate">{loc.name}</h4>
                          </div>
                          {isCurrent && (
                            <span className="flex items-center gap-1.5 bg-accent text-accent-ink px-2 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider shrink-0">
                              {t.map.youAreHere}
                            </span>
                          )}
                        </div>

                        <p className="text-ink-2 text-xs leading-relaxed mb-3 pr-2">
                          {loc.description}
                        </p>

                        <div className="flex items-center justify-between text-[9px] text-ink-2 pt-2 border-t border-line">
                          <span className="uppercase font-semibold tracking-wider bg-surface px-2 py-0.5 rounded border border-line capitalize">
                            {t.map.types[loc.type as keyof typeof t.map.types] || loc.type}
                          </span>
                          <span className="italic">
                            {t.map.status[loc.status as keyof typeof t.map.status] || loc.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}