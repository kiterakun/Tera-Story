import { useTranslation } from '../../i18n';
import { LOCATION_TYPE_STYLES, getLocationStatusStyle } from './locationStyles';

const ORDERED_TYPES = ['town', 'dungeon', 'wilderness', 'ruin', 'sanctuary', 'crossroad'] as const;
const ORDERED_STATUSES = ['visited', 'known', 'cleared'] as const;

/**
 * MapLegend — location type + discovery status legend.
 *
 * W4-S01: the legend used to build its swatches by string-replacing a
 * `text-*` class with `bg-*`, which broke the moment the palette moved to
 * semantic tokens. Each entry now carries its own swatch class.
 */
export function MapLegend() {
  const t = useTranslation();
  return (
    <div
      className="bg-surface border border-line p-3 rounded-xl"
      role="region"
      aria-label={t.map.legendLabel}
    >
      <h4 className="text-xs font-semibold text-ink-2 mb-2 uppercase tracking-wider">
        {t.map.legendLabel}
      </h4>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        {ORDERED_TYPES.map((key) => {
          const style = LOCATION_TYPE_STYLES[key];
          if (!style) return null;
          return (
            <div key={key} className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${style.chip} border-current ${style.text}`}
                aria-hidden="true"
              />
              <dt className="text-[10px] text-ink-2">
                {t.map.types[key] ?? key}
              </dt>
            </div>
          );
        })}
        {ORDERED_STATUSES.map((key) => {
          const style = getLocationStatusStyle(key);
          return (
            <div key={key} className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 border-current ${style.bg} ${style.text}`}
                aria-hidden="true"
              />
              <dt className="text-[10px] text-ink-2">
                {t.map.status[style.labelKey as keyof typeof t.map.status]}
              </dt>
            </div>
          );
        })}
      </dl>
    </div>
  );
}