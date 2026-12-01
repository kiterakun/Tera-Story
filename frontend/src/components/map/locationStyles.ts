/**
 * Location type / status presentation — single source of truth.
 *
 * W4-S01: the map feature previously hard-coded its chips with legacy
 * Tailwind palette classes (amber-700, red-900, stone-800 …) in
 * `location-constants.ts`, which meant every theme rendered the same
 * saturated map palette instead of the four soft material themes.
 *
 * Colors now come from the semantic tokens (`--accent`, `--secondary`,
 * `--success`, `--warning`, `--danger`, `--line`) through the Tailwind
 * aliases declared in `tailwind.config.ts` — no literal hue classes.
 */

import {
  Home,
  AlertTriangle,
  TreePine,
  Eye,
  Shield,
  Crosshair,
  MapPin,
  type LucideIcon,
} from 'lucide-react';

export interface LocationTypeStyle {
  /** Lucide icon component. */
  icon: LucideIcon;
  /** Foreground (icon + label) class. */
  text: string;
  /** Soft background class for the type chip. */
  chip: string;
}

export const LOCATION_TYPE_STYLES: Record<string, LocationTypeStyle> = {
  town:       { icon: Home,          text: 'text-secondary', chip: 'bg-secondary/10 border-secondary/30' },
  dungeon:    { icon: AlertTriangle, text: 'text-danger',    chip: 'bg-danger/10 border-danger/30' },
  wilderness: { icon: TreePine,      text: 'text-success',   chip: 'bg-success/10 border-success/30' },
  ruin:       { icon: Eye,           text: 'text-ink-2',     chip: 'bg-ink-2/10 border-line' },
  sanctuary:  { icon: Shield,        text: 'text-info',      chip: 'bg-info/10 border-info/30' },
  crossroad:  { icon: Crosshair,     text: 'text-warning',   chip: 'bg-warning/10 border-warning/30' },
};

const FALLBACK_TYPE_STYLE: LocationTypeStyle = {
  icon: MapPin,
  text: 'text-ink-2',
  chip: 'bg-ink-2/10 border-line',
};

export function getLocationTypeStyle(type: string | undefined | null): LocationTypeStyle {
  if (!type) return FALLBACK_TYPE_STYLE;
  return LOCATION_TYPE_STYLES[type] ?? FALLBACK_TYPE_STYLE;
}

/** Location discovery status — labels live in the `map.status` i18n namespace. */
export interface LocationStatusStyle {
  /** i18n key under `map.status`. */
  labelKey: string;
  text: string;
  bg: string;
}

export const LOCATION_STATUS_STYLES: Record<string, LocationStatusStyle> = {
  undiscovered: { labelKey: 'undiscovered', text: 'text-ink-2',  bg: 'bg-ink-2/10' },
  known:        { labelKey: 'known',        text: 'text-info',   bg: 'bg-info/10' },
  visited:      { labelKey: 'visited',      text: 'text-success', bg: 'bg-success/10' },
  cleared:      { labelKey: 'cleared',      text: 'text-warning', bg: 'bg-warning/10' },
};

const FALLBACK_STATUS_STYLE: LocationStatusStyle = {
  labelKey: 'undiscovered',
  text: 'text-ink-2',
  bg: 'bg-ink-2/10',
};

export function getLocationStatusStyle(status: string | undefined | null): LocationStatusStyle {
  if (!status) return FALLBACK_STATUS_STYLE;
  return LOCATION_STATUS_STYLES[status] ?? FALLBACK_STATUS_STYLE;
}

/** Dangerous-region thresholds (shared by both map variants). */
export const REGION_DANGER_HIGH = 7;
export const REGION_DANGER_MID = 4;

/** Danger chip class by level — semantic tokens, no literal hues. */
export function regionDangerChip(dangerLevel: number): string {
  if (dangerLevel > REGION_DANGER_HIGH) return 'bg-danger/10 text-danger border-danger/30';
  if (dangerLevel > REGION_DANGER_MID) return 'bg-warning/10 text-warning border-warning/30';
  return 'bg-success/10 text-success border-success/30';
}

/** Danger chip text color alone (used by the legend). */
export function regionDangerText(dangerLevel: number): string {
  if (dangerLevel > REGION_DANGER_HIGH) return 'text-danger';
  if (dangerLevel > REGION_DANGER_MID) return 'text-warning';
  return 'text-success';
}