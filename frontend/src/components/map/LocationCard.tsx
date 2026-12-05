import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { DynamicStatList } from '../DynamicStatDisplay';
import type { Location } from '../../services/mapApi';
import type { ResourceTemplate } from '@/types/entities';
import {
  getLocationTypeStyle,
  getLocationStatusStyle,
} from './locationStyles';
import { formatArea, compassDirection } from './geoLayout';

interface LocationCardProps {
  location: Location;
  isCurrent?: boolean;
  isExpanded?: boolean;
  onToggle?: () => void;
  templates?: ResourceTemplate[];
  /** Names of connected locations (resolved by the parent). */
  neighborNames?: string[];
  /** Display unit for the location's area (e.g. 'km²'). */
  areaUnit?: string;
}

/**
 * LocationCard — one discovered location in the playthrough map.
 *
 * W4-S01: restyled onto the soft-material tokens (surface / line / ink /
 * accent). The card is only used by the **playthrough** map; the world map
 * lists regions, not locations (DESIGN.md §3).
 */
export function LocationCard({ location, isCurrent, isExpanded, onToggle, templates, neighborNames, areaUnit }: LocationCardProps) {
  const t = useTranslation();
  const typeStyle = getLocationTypeStyle(location.type);
  const Icon = typeStyle.icon;
  const statusInfo = getLocationStatusStyle(location.status);
  const statusLabel = t.map.status[statusInfo.labelKey as keyof typeof t.map.status];
  const direction = compassDirection(location.pos);
  const directionLabel = t.map.directions[direction];
  const [internalExpanded, setInternalExpanded] = useState(false);
  const expanded = isExpanded ?? internalExpanded;
  const handleClick = () => {
    if (onToggle) onToggle();
    else setInternalExpanded((prev) => !prev);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleClick();
        }
      }}
      className={`rounded-xl border p-4 transition-colors duration-fast ease-standard ${
        isCurrent
          ? 'border-accent/60 bg-accent-soft shadow-sm'
          : 'border-line bg-surface hover:border-ink-2'
      } ${onToggle || !isExpanded ? 'cursor-pointer hover:border-ink-2' : ''}`}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${typeStyle.text}`}>
          <Icon size={20} aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-ink text-base">{location.name}</h3>
            {isCurrent && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-accent text-accent-ink">
                {t.map.currentBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className={`inline-flex items-center gap-1 text-xs ${typeStyle.text}`}>
              {t.map.types[location.type as keyof typeof t.map.types] || location.type}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${statusInfo.bg} ${statusInfo.text}`}
            >
              {statusLabel}
            </span>
            {location.area != null && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-surface-2 text-ink-2 border border-line">
                {t.map.areaLabel}: {formatArea(location.area, location.areaUnit || areaUnit)}
              </span>
            )}
            {direction !== 'C' && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-surface-2 text-ink-2 border border-line">
                {t.map.directionLabel}: {directionLabel}
              </span>
            )}
          </div>
          {neighborNames && neighborNames.length > 0 && (
            <p className="mt-1 text-[10px] text-ink-2">
              {t.map.neighborsLabel}: {neighborNames.join(', ')}
            </p>
          )}
          {expanded && (
            <div className="mt-2 space-y-2">
              <p className="text-sm text-ink-2 leading-relaxed break-words">{location.description}</p>
              {location.dynamicStats && location.dynamicStats.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {location.dynamicStats.map((stat, idx) => (
                    <div key={idx} className="bg-surface-2 rounded-lg px-2 py-1">
                      <DynamicStatList stats={[stat]} templates={templates} compact />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {!expanded && location.description && (
            <p className="text-sm text-ink-2 mt-1 line-clamp-2 sm:line-clamp-3 break-words">
              {location.description}
            </p>
          )}
        </div>
        <div className="text-ink-2 shrink-0">
          {expanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}