import { Mountain } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { LocationCard } from './LocationCard';
import { regionDangerChip } from './locationStyles';
import type { Location } from '../../services/mapApi';
import type { ResourceTemplate } from '@/types/entities';

interface RegionGroupProps {
  regionName: string;
  continentName?: string;
  locations: Location[];
  currentLocationId?: string;
  expandedId?: string | null;
  onToggleLocation?: (id: string) => void;
  templates?: ResourceTemplate[];
  /** Danger level of the region (0–10) when known. */
  dangerLevel?: number;
  /** Display unit for location areas (e.g. 'km²'). */
  areaUnit?: string;
}

/**
 * RegionGroup — a region heading with its locations.
 *
 * W4-S01: restyled onto soft-material tokens. Used by the **playthrough**
 * map only (the world map shows regions without their playthrough-specific
 * locations, because locations live per playthrough).
 */
export function RegionGroup({
  regionName,
  continentName,
  locations,
  currentLocationId,
  expandedId,
  onToggleLocation,
  templates,
  dangerLevel,
  areaUnit,
}: RegionGroupProps) {
  const t = useTranslation();
  const nameById = new Map(locations.map((l) => [l._id, l.name]));
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 px-1 flex-wrap">
        <Mountain size={14} className="text-ink-2 shrink-0" aria-hidden="true" />
        <h3 className="font-display text-ink text-sm">{regionName}</h3>
        {continentName && <span className="text-xs text-ink-2">({continentName})</span>}
        {typeof dangerLevel === 'number' && (
          <span
            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${regionDangerChip(dangerLevel)}`}
          >
            {t.map.dangerLabel.replace('{level}', String(dangerLevel))}
          </span>
        )}
        <span className="text-xs text-ink-2 ml-auto">
          {t.map.locationsCount.replace('{count}', String(locations.length))}
        </span>
      </div>
      <div className="space-y-2 pl-4 border-l-2 border-line">
        {locations.map((loc) => (
          <LocationCard
            key={loc._id}
            location={loc}
            isCurrent={loc._id === currentLocationId}
            isExpanded={expandedId === loc._id}
            onToggle={onToggleLocation ? () => onToggleLocation(loc._id) : undefined}
            templates={templates}
            areaUnit={areaUnit}
            neighborNames={(loc.connectedLocations ?? [])
              .map((id) => nameById.get(id))
              .filter((n): n is string => Boolean(n))}
          />
        ))}
      </div>
    </div>
  );
}