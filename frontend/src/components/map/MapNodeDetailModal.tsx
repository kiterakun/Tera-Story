import { useMemo } from 'react';
import { ChevronRight, Compass, LocateFixed, MapPin } from 'lucide-react';
import { Modal } from '../../design-system/Modal';
import { useTranslation } from '../../i18n';
import type { MapNode } from '../../services/mapApi';
import type { DynamicStat } from '../../types/entities';
import { buildMapTreeModel, ancestorsOf } from './mapTreeLayout';

interface MapNodeDetailModalProps {
  node: MapNode | null;
  nodes: MapNode[];
  currentNodeId: string | null;
  travelToId: string | null;
  /** Author view (world customiser): show real names/details even for
   *  undiscovered nodes instead of fog masking. */
  unmasked?: boolean;
  onClose: () => void;
  onSelectNode: (id: string) => void;
  onLocateNode: (id: string) => void;
}

function formatStatValue(stat: DynamicStat): string {
  if (typeof stat.maxV === 'number') return `${stat.v}/${stat.maxV}`;
  if (stat.v === null || stat.v === undefined) return '';
  return String(stat.v);
}

function formatRawValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/**
 * Center detail modal for one map node (opened by clicking its overview
 * card). Undiscovered/pruned-fog nodes render only the generic hint — names,
 * descriptions and stats beyond the fog frontier are never shown. Ancestor,
 * child and connection chips switch the modal to that node.
 */
export function MapNodeDetailModal({
  node,
  nodes,
  currentNodeId,
  travelToId,
  unmasked = false,
  onClose,
  onSelectNode,
  onLocateNode,
}: MapNodeDetailModalProps) {
  const t = useTranslation();
  const model = useMemo(() => buildMapTreeModel(nodes, { maskUndiscovered: !unmasked }), [nodes, unmasked]);

  if (!node) return null;

  const masked = !unmasked && (node.status === 'undiscovered' || !model.parentOf.has(node._id));
  const displayName = (n: MapNode) =>
    !unmasked && (n.status === 'undiscovered' || !model.parentOf.has(n._id)) ? t.map.status.undiscovered : n.name;
  const tierLabel = (tier: string) =>
    (t.playthrough.tiers as unknown as Record<string, string>)[tier] ?? tier;
  const statusLabel = (status: string) =>
    (t.map.status as unknown as Record<string, string>)[status] ?? status;

  const ancestors = ancestorsOf(model, node._id).reverse(); // root → parent
  const children = (model.childrenOf.get(node._id) ?? [])
    .map((id) => model.byId.get(id))
    .filter((n): n is MapNode => Boolean(n));
  const connectionIds = [...new Set([...(node.neighbors ?? []), ...(node.connectedNodeIds ?? [])])];
  const portalIds = [...(node.portalEdgeIds ?? [])];

  const renderChip = (target: MapNode) => (
    <button
      key={target._id}
      type="button"
      onClick={() => onSelectNode(target._id)}
      className="inline-flex max-w-full items-center gap-1 break-words rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs text-ink-2 transition-colors hover:border-accent hover:text-accent min-h-[36px]"
    >
      {target._id === currentNodeId && <MapPin size={12} aria-hidden="true" className="text-accent" />}
      {displayName(target)}
    </button>
  );

  const statRows: Array<{ key: string; value: string; depth: number }> = [];
  const collectStats = (stats: DynamicStat[] | undefined, depth: number) => {
    for (const s of stats ?? []) {
      statRows.push({ key: s.k, value: formatStatValue(s), depth });
      if (s.children?.length) collectStats(s.children, depth + 1);
    }
  };
  if (!masked) collectStats(node.dynamicStats, 0);
  const mandatoryEntries = !masked && node.mandatory ? Object.entries(node.mandatory) : [];

  return (
    <Modal open onClose={onClose} title={masked ? t.map.status.undiscovered : node.name} size="lg">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {masked ? (
          <p className="text-sm text-ink-2">{t.map.tree.undiscoveredHint}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-surface-2 border border-line px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-ink-2">
                {tierLabel(node.tierType)}
              </span>
              <span className="rounded-full bg-surface-2 border border-line px-2 py-0.5 text-xs text-ink-2">
                {statusLabel(node.status)}
              </span>
              {node._id === currentNodeId && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                  <MapPin size={12} aria-hidden="true" />
                  {t.map.currentBadge}
                </span>
              )}
              {node._id === travelToId && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                  <Compass size={12} aria-hidden="true" />
                  {t.playthrough.traveling}
                </span>
              )}
              <button
                type="button"
                onClick={() => onLocateNode(node._id)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent min-h-[36px]"
              >
                <LocateFixed size={14} aria-hidden="true" />
                {t.map.tree.locate}
              </button>
            </div>

            {ancestors.length > 0 && (
              <nav aria-label={t.map.tree.path} className="flex flex-wrap items-center gap-1 text-xs text-ink-2">
                <span className="mr-1 font-medium uppercase tracking-wide">{t.map.tree.path}:</span>
                {ancestors.map((id) => {
                  const a = model.byId.get(id);
                  if (!a) return null;
                  return (
                    <span key={id} className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => onSelectNode(id)} className="rounded px-1 py-0.5 hover:text-accent">
                        {displayName(a)}
                      </button>
                      <ChevronRight size={12} aria-hidden="true" className="text-ink-2/50" />
                    </span>
                  );
                })}
                <span className="font-medium text-ink">{displayName(node)}</span>
              </nav>
            )}

            <p className="text-sm leading-relaxed text-ink-2">
              {node.description || <span className="italic text-ink-2/60">{t.map.tree.noDescription}</span>}
            </p>

            {typeof node.area === 'number' && node.area > 0 && (
              <p className="text-sm text-ink-2">
                {t.playthrough.areaLabel
                  .replace('{area}', String(Math.round(node.area)))
                  .replace('{unit}', node.areaUnit || 'km²')}
              </p>
            )}

            {mandatoryEntries.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-ink-2">{t.map.multiverse.mandatory}</h3>
                <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {mandatoryEntries.map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs">
                      <dt className="min-w-0 break-words text-ink-2">{k}</dt>
                      <dd className="min-w-0 break-all text-right font-medium text-ink">{formatRawValue(v)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {statRows.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-ink-2">{t.map.multiverse.dynamicStats}</h3>
                <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {statRows.map((row, i) => (
                    <div
                      key={`${row.key}-${i}`}
                      className={`flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs ${row.depth === 1 ? 'ml-3' : ''} ${row.depth >= 2 ? 'ml-6' : ''}`}
                    >
                      <dt className="min-w-0 break-words text-ink-2">{row.key}</dt>
                      <dd className="min-w-0 break-all text-right font-medium text-ink">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {children.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-ink-2">{t.map.tree.children}</h3>
                <div className="flex flex-wrap gap-1.5">{children.map(renderChip)}</div>
              </section>
            )}

            {connectionIds.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-ink-2">{t.map.tree.connections}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {connectionIds.map((id) => {
                    const target = model.byId.get(id);
                    return target ? renderChip(target) : null;
                  })}
                </div>
              </section>
            )}

            {portalIds.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-ink-2">{t.map.tree.portals}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {portalIds.map((id) => {
                    const target = model.byId.get(id);
                    return target ? renderChip(target) : null;
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
