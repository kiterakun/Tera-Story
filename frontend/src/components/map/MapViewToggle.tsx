import { useTranslation } from '../../i18n';

interface MapViewToggleProps {
  viewMode: 'standard' | '3level';
  onChange: (mode: 'standard' | '3level') => void;
}

/**
 * MapViewToggle — standard (region list) vs 3-level hierarchical view.
 *
 * Only used by the **playthrough** map; the world map has a single
 * representation (regions per continent).
 *
 * W4-S01: restyled onto soft-material tokens (`bg-surface`, `border-line`,
 * `text-accent`). Tabs keep `role="tab"` + `aria-selected` so keyboard and
 * screen-reader users can switch views without a mouse.
 */
export function MapViewToggle({ viewMode, onChange }: MapViewToggleProps) {
  const t = useTranslation();
  const modes: Array<{ mode: 'standard' | '3level'; label: string }> = [
    { mode: 'standard', label: t.map.standardView },
    { mode: '3level', label: t.map.threeLevelMap },
  ];

  return (
    <div
      className="flex items-center bg-surface-2 border border-line p-1 rounded-xl shrink-0 w-full md:w-auto"
      role="tablist"
      aria-label={t.layout.mapViewMode}
    >
      {modes.map(({ mode, label }) => (
        <button
          key={mode}
          type="button"
          role="tab"
          aria-selected={viewMode === mode}
          onClick={() => onChange(mode)}
          className={`flex-1 md:flex-initial flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold rounded-lg transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            viewMode === mode
              ? 'bg-accent text-accent-ink'
              : 'text-ink-2 hover:text-ink hover:bg-surface'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}