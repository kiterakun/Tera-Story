import { useTranslation } from '../../i18n';
import type { Location } from '../../services/mapApi';
import { project, nodeRadius, formatPercent } from './geoLayout';
import { locationTypeVar } from './locationStyles';

interface RegionSpatialMapProps {
  regionName: string;
  locations: Location[];
  currentLocationId?: string;
}

/**
 * RegionSpatialMap — a spatial SVG view of one region's locations.
 *
 * Locations are drawn at their normalised `pos` (region frame), sized by
 * `areaPercent`, coloured by type. `connectedLocations` edges are drawn as
 * lines. Undiscovered locations appear as fog (dashed, muted, no name) so the
 * player sees "there is something here" without spoiling it.
 */
export function RegionSpatialMap({ regionName, locations, currentLocationId }: RegionSpatialMapProps) {
  const t = useTranslation();

  if (locations.length === 0) return null;

  const nodes = locations.map((l, i) => {
    const fallback = { x: (i + 0.5) / locations.length, y: 0.5 };
    return { l, ...project(l.pos ?? fallback) };
  });
  const byId = new Map(nodes.map((n) => [n.l._id, n]));

  const edges: Array<{ a: (typeof nodes)[number]; b: (typeof nodes)[number] }> = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    for (const otherId of n.l.connectedLocations ?? []) {
      const key = [n.l._id, otherId].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const other = byId.get(otherId);
      if (other) edges.push({ a: n, b: other });
    }
  }

  return (
    <figure className="rounded-xl border border-line bg-surface overflow-hidden">
      <svg viewBox="0 0 100 100" className="block w-full h-auto" role="img" aria-label={regionName}>
        {edges.map(({ a, b }) => (
          <line
            key={`${a.l._id}-${b.l._id}`}
            x1={a.cx}
            y1={a.cy}
            x2={b.cx}
            y2={b.cy}
            stroke="var(--line)"
            strokeWidth={0.4}
          />
        ))}
        {nodes.map(({ l, cx, cy }) => {
          const isCurrent = l._id === currentLocationId;
          const undiscovered = l.status === 'undiscovered';
          const r = nodeRadius(l.areaPercent, 7, 3);
          const color = undiscovered ? 'var(--muted)' : locationTypeVar(l.type);
          return (
            <g key={l._id}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={undiscovered ? 'var(--surface-2)' : 'var(--surface)'}
                stroke={isCurrent ? 'var(--accent)' : color}
                strokeWidth={isCurrent ? 0.9 : 0.5}
                strokeDasharray={undiscovered ? '2 2' : undefined}
              />
              <text x={cx} y={cy + 0.8} textAnchor="middle" fontSize={2.2} fill="var(--ink)" fontWeight={600}>
                {undiscovered ? '?' : l.name}
              </text>
              {!undiscovered && l.areaPercent != null && (
                <text x={cx} y={cy + 3.2} textAnchor="middle" fontSize={1.7} fill="var(--ink-2)">
                  {formatPercent(l.areaPercent)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="px-4 py-2 text-[10px] text-ink-2 border-t border-line flex items-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full border border-dashed border-ink-2 bg-surface-2" aria-hidden="true" />
        {t.map.undiscoveredFog}
      </figcaption>
    </figure>
  );
}