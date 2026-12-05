import { useTranslation } from '../../i18n';
import type { MapData } from '../../services/mapApi';
import { project, nodeRadius, formatArea } from './geoLayout';

interface WorldSpatialMapProps {
  mapData: MapData | null;
}

/**
 * WorldSpatialMap — a spatial SVG view of the world map.
 *
 * Continents are drawn at their normalised `center` (world frame), sized by
 * `areaPercent`. Symmetric `neighborContinents` edges are drawn as lines, so
 * the world reads as a graph, not just a list. Continents without coordinates
 * fall back to an even ring so the view is always usable.
 */
export function WorldSpatialMap({ mapData }: WorldSpatialMapProps) {
  const t = useTranslation();
  const continents = mapData?.continents ?? [];

  if (continents.length === 0) return null;

  const totalArea = mapData?.totalAreaKm2 ?? null;
  const nodes = continents.map((c, i) => {
    const fallback = { x: (i + 0.5) / continents.length, y: 0.5 };
    const center = c.center ?? fallback;
    return { c, ...project(center) };
  });
  const byId = new Map(nodes.map((n) => [n.c._id, n]));

  const edges: Array<{ a: (typeof nodes)[number]; b: (typeof nodes)[number] }> = [];
  const seen = new Set<string>();
  for (const n of nodes) {
    for (const otherId of n.c.neighborContinents ?? []) {
      const key = [n.c._id, otherId].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const other = byId.get(otherId);
      if (other) edges.push({ a: n, b: other });
    }
  }

  return (
    <figure className="rounded-xl border border-line bg-surface overflow-hidden">
      <svg
        viewBox="0 0 100 100"
        className="block w-full h-auto"
        role="img"
        aria-label={t.map.worldMapLabel}
      >
        {edges.map(({ a, b }) => (
          <line
            key={`${a.c._id}-${b.c._id}`}
            x1={a.cx}
            y1={a.cy}
            x2={b.cx}
            y2={b.cy}
            stroke="var(--line)"
            strokeWidth={0.4}
          />
        ))}
        {nodes.map(({ c, cx, cy }) => {
          const r = nodeRadius(c.areaPercent, 9, 4);
          const area = totalArea != null && c.areaPercent != null ? (totalArea * c.areaPercent) / 100 : null;
          return (
            <g key={c._id}>
              <circle cx={cx} cy={cy} r={r} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={0.5} />
              <text
                x={cx}
                y={cy + 0.8}
                textAnchor="middle"
                fontSize={2.4}
                fill="var(--ink)"
                fontWeight={600}
              >
                {c.name}
              </text>
              {area != null && (
                <text x={cx} y={cy + 3.6} textAnchor="middle" fontSize={1.8} fill="var(--ink-2)">
                  {formatArea(area)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {totalArea != null && (
        <figcaption className="px-4 py-2 text-[10px] text-ink-2 border-t border-line">
          {t.map.totalAreaLabel.replace('{area}', formatArea(totalArea) || String(totalArea))}
        </figcaption>
      )}
    </figure>
  );
}