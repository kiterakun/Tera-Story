import { useTranslation } from '../../i18n';
import { Globe, Mountain } from 'lucide-react';
import { regionDangerChip } from './locationStyles';
import { formatArea, formatPercent } from './geoLayout';
import type { MapData } from '../../services/mapApi';

interface ContinentListProps {
  mapData: MapData | null;
}

/**
 * ContinentList — the **world map** surface (`/worlds/:worldId/map`).
 *
 * Shows continents → regions with their templates (climate, culture,
 * terrain, danger, resources). Locations are deliberately NOT listed here:
 * `Location` documents are playthrough-specific, so the world map can only
 * describe the *template* of each region (DESIGN.md §3).
 *
 * W4-S01: restyled onto soft-material tokens (surface / line / ink / accent)
 * and danger chips moved into `regionDangerChip`, so all four themes read
 * the same way.
 */
export function ContinentList({ mapData }: ContinentListProps) {
  const t = useTranslation();

  if (!mapData || !mapData.continents || mapData.continents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-ink-2 bg-surface-2/40 border border-dashed border-line rounded-xl">
        <Globe size={48} className="text-ink-2 mb-3" aria-hidden="true" />
        <p className="text-sm font-medium">{t.map.noContinentData}</p>
      </div>
    );
  }

  const totalArea = mapData.totalAreaKm2 ?? null;
  const areaUnit = mapData.areaUnit ?? 'km²';
  const nameById = new Map(mapData.continents.map((c) => [c._id, c.name]));

  return (
    <div className="space-y-8">
      {mapData.continents.map((continent) => (
        <article
          key={continent._id}
          aria-labelledby={`continent-${continent._id}-title`}
          className="bg-surface border border-line rounded-xl overflow-hidden"
        >
          <header className="bg-surface-2 px-5 sm:px-6 py-4 border-b border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <Globe className="text-accent shrink-0" size={20} aria-hidden="true" />
                <h2
                  id={`continent-${continent._id}-title`}
                  className="text-xl sm:text-2xl font-display text-ink"
                >
                  {continent.name}
                </h2>
              </div>
              <dl className="text-xs text-ink-2 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="flex gap-1">
                  <dt>{t.map.climateLabel}</dt>
                  <dd className="text-ink font-medium">{continent.climate}</dd>
                </div>
                <span aria-hidden="true">•</span>
                <div className="flex gap-1">
                  <dt>{t.map.cultureLabel}</dt>
                  <dd className="text-ink font-medium">{continent.dominantCulture}</dd>
                </div>
                <span aria-hidden="true">•</span>
                <div className="flex gap-1">
                  <dt>{t.map.terrainLabel}</dt>
                  <dd className="text-ink font-medium">{continent.terrainType}</dd>
                </div>
              </dl>
            </div>
            <span className="self-start sm:self-auto shrink-0 bg-accent-soft border border-line text-ink-2 text-xs px-3 py-1 rounded-full font-medium">
              {t.worldCreate.regionsCount.replace('{count}', String(continent.regions?.length || 0))}
            </span>
          </header>

          {continent.areaPercent != null && (
            <p className="px-5 sm:px-6 pt-3 text-xs text-ink-2">
              {t.map.areaLabel}: {formatPercent(continent.areaPercent)}
              {totalArea != null && ` · ${formatArea((totalArea * continent.areaPercent) / 100, areaUnit)}`}
            </p>
          )}

          <div className="p-5 sm:p-6 space-y-6">
            <p className="text-ink-2 leading-relaxed text-sm border-l-2 border-accent/40 pl-4 bg-accent-soft/40 py-2.5 rounded-r-lg">
              {continent.description}
            </p>

            {continent.regions && continent.regions.length > 0 ? (
              <section aria-label={t.map.regionListLabel} className="space-y-4">
                <h3 className="text-xs uppercase tracking-wider text-ink-2 font-semibold flex items-center gap-2">
                  <Mountain size={14} aria-hidden="true" />
                  {t.map.regionListLabel}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {continent.regions.map((region) => (
                    <article
                      key={region._id}
                      aria-labelledby={`region-${region._id}-title`}
                      className="bg-surface-2/40 border border-line rounded-xl p-4 sm:p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <h4
                            id={`region-${region._id}-title`}
                            className="font-display font-semibold text-ink text-base"
                          >
                            {region.name}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${regionDangerChip(region.dangerLevel)}`}
                          >
                            {t.map.dangerLabel.replace('{level}', String(region.dangerLevel))}
                          </span>
                        </div>
                        <p className="text-ink-2 text-xs leading-relaxed mb-4 whitespace-pre-wrap">
                          {region.description}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line mt-auto text-[10px] text-ink-2">
                        <span className="px-2 py-0.5 bg-surface rounded-md border border-line capitalize">
                          {region.terrainType}
                        </span>
                        {region.areaPercent != null && (
                          <span className="px-2 py-0.5 bg-surface rounded-md border border-line">
                            {t.map.areaLabel}: {formatPercent(region.areaPercent)}
                          </span>
                        )}
                        {region.neighborRegions && region.neighborRegions.length > 0 && (
                          <span className="px-2 py-0.5 bg-surface rounded-md border border-line">
                            {t.map.neighborsLabel}: {region.neighborRegions
                              .map((id) => nameById.get(id) ?? continent.regions?.find((r) => r._id === id)?.name ?? '')
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        )}
                        {region.resources && region.resources.length > 0 && (
                          <div className="flex items-center gap-1 flex-wrap">
                            <span aria-hidden="true">•</span>
                            {region.resources.map((res, ri) => (
                              <span
                                key={ri}
                                className="bg-accent-soft text-ink-2 px-1.5 py-0.5 rounded border border-line"
                              >
                                {res}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <p className="text-xs text-ink-2 italic">{t.map.noRegionsDefined}</p>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}