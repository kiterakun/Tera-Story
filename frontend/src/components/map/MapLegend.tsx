import { useTranslation } from '../../i18n';
import { LOCATION_TYPE_STYLES, getLocationStatusStyle } from './locationStyles';
import type { Location } from '../../services/mapApi';

const ORDERED_TYPES = ['town', 'dungeon', 'wilderness', 'ruin', 'sanctuary', 'crossroad'] as const;
const ORDERED_STATUSES = ['visited', 'known', 'cleared', 'undiscovered'] as const;

interface MapLegendProps {
  /** The locations actually on this map — the legend only explains these. */
  locations: Location[];
}

/**
 * MapLegend — location type + discovery status legend.
 *
 * Data-driven: it counts the types and statuses present in `locations` and
 * only lists those, with a count per entry. A static legend that always shows
 * every type/status (Town, Dungeon, …, Visited, Known, Explored) is noise on a
 * map that has none of them — e.g. a fresh playthrough with a single
 * discovered ruin. When there is nothing to explain, the legend renders
 * nothing at all.
 *
 * W4-S01: each entry carries its own swatch class (no `text-*`→`bg-*` string
 * replacement, which broke when the palette moved to semantic tokens).
 */
export function MapLegend({ locations }: MapLegendProps) {
  const t = useTranslation();

  const typeCounts = new Map<string, number>();
  const statusCounts = new Map<string, number>();
  for (const loc of locations) {
    typeCounts.set(loc.type, (typeCounts.get(loc.type) ?? 0) + 1);
    statusCounts.set(loc.status, (statusCounts.get(loc.status) ?? 0) + 1);
  }
  const presentTypes = ORDERED_TYPES.filter((key) => typeCounts.has(key));
  const presentStatuses = ORDERED_STATUSES.filter((key) => statusCounts.has(key));

  if (presentTypes.length === 0 && presentStatuses.length === 0) return null;

  return (
    <div
      className="bg-surface border border-line p-4 rounded-xl"
      role="region"
      aria-label={t.map.legendLabel}
    >
      <h4 className="text-xs font-semibold text-ink-2 mb-3 uppercase tracking-wider">
        {t.map.legendLabel}
      </h4>

      {presentTypes.length > 0 && (
        <div className="mb-3 last:mb-0">
          <p className="text-[10px] uppercase tracking-wider text-ink-2/70 mb-1.5">
            {t.map.legendTypes}
          </p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            {presentTypes.map((key) => {
              const style = LOCATION_TYPE_STYLES[key];
              if (!style) return null;
              return (
                <div key={key} className="flex items-center gap-1.5">
                  <dt className="flex min-w-0 items-center gap-1.5 text-[10px] text-ink-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${style.chip} border-current ${style.text}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{t.map.types[key] ?? key}</span>
                  </dt>
                  <dd className="ml-auto text-[10px] font-semibold text-ink-2/60 tabular-nums">
                    {typeCounts.get(key)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}

      {presentStatuses.length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-ink-2/70 mb-1.5">
            {t.map.legendStatus}
          </p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            {presentStatuses.map((key) => {
              const style = getLocationStatusStyle(key);
              return (
                <div key={key} className="flex items-center gap-1.5">
                  <dt className="flex min-w-0 items-center gap-1.5 text-[10px] text-ink-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 border-current ${style.bg} ${style.text}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {t.map.status[style.labelKey as keyof typeof t.map.status]}
                    </span>
                  </dt>
                  <dd className="ml-auto text-[10px] font-semibold text-ink-2/60 tabular-nums">
                    {statusCounts.get(key)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-line space-y-1">
        <p className="text-[10px] text-ink-2/70 flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full bg-accent/40 border border-accent" aria-hidden="true" />
          {t.map.legendAreaHint}
        </p>
        <p className="text-[10px] text-ink-2/70 flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full border border-ink-2 bg-surface-2" aria-hidden="true" />
          {t.map.directionLabel} · {t.map.neighborsLabel}
        </p>
      </div>
    </div>
  );
}