import { memo } from 'react';
import { Compass, EyeOff, Minus, Plus } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useTranslation } from '../../i18n';
import type { MapNode } from '../../services/mapApi';
import { MAP_CARD_HEIGHT, MAP_CARD_WIDTH } from './mapTreeLayout';

export interface MapNodeCardData {
  // Index signature required by @xyflow/react's Node<Data> constraint.
  [key: string]: unknown;
  node: MapNode;
  /** Fog masking (playthrough view only): undiscovered cards render masked.
   *  The world customiser passes false so undiscovered nodes show real names. */
  masked?: boolean;
  isCurrent: boolean;
  isTravelDest: boolean;
  isCollapsed: boolean;
  hasChildren: boolean;
  hiddenDescendantCount: number;
  onToggleCollapse: (id: string) => void;
}

export type MapFlowNode = Node<MapNodeCardData>;

/**
 * Compact overview card for one map node. Fixed size (layout depends on it):
 * tier chip + status icons, name, 2-line description clamp, area meta and a
 * subtree expand/collapse toggle. Full detail lives in the center modal.
 * Undiscovered nodes render as a masked fog card — no name/description leak.
 */
export const MapNodeCard = memo(function MapNodeCard({ data, selected }: NodeProps<MapFlowNode>) {
  const t = useTranslation();
  const { node, isCurrent, isTravelDest, isCollapsed, hasChildren, hiddenDescendantCount, onToggleCollapse } = data;
  const masked = data.masked ?? node.status === 'undiscovered';
  const tierLabel = (t.playthrough.tiers as unknown as Record<string, string>)[node.tierType] ?? node.tierType;
  const statusLabel = (t.map.status as unknown as Record<string, string>)[node.status] ?? node.status;

  return (
    <div
      className={`relative flex flex-col gap-1 rounded-xl border bg-surface p-2.5 shadow-sm transition-shadow ${
        masked ? 'border-dashed border-line bg-surface-2/60' : 'border-line'
      } ${isCurrent ? 'border-accent ring-2 ring-accent/60' : ''} ${
        isTravelDest ? 'border-warning ring-2 ring-warning/50' : ''
      } ${selected && !isCurrent && !isTravelDest ? 'ring-2 ring-accent/70' : ''}`}
      style={{ width: MAP_CARD_WIDTH, height: MAP_CARD_HEIGHT }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      <Handle type="source" position={Position.Right} isConnectable={false} className="!opacity-0" />

      <div className="flex items-center gap-1.5">
        {!masked && (
          <span className="rounded bg-surface-2 border border-line px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-ink-2">
            {tierLabel}
          </span>
        )}
        {!masked && node.status === 'undiscovered' && (
          <span className="rounded-full border border-dashed border-line px-1.5 py-0.5 text-[9px] text-ink-2/70">
            {statusLabel}
          </span>
        )}
        <span className="ml-auto flex items-center gap-1">
          {masked && <EyeOff size={13} className="text-ink-2/60" aria-hidden="true" />}
          {isCurrent && (
            <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[9px] font-medium text-accent">
              {t.map.currentBadge}
            </span>
          )}
          {isTravelDest && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-warning/15 px-1.5 py-0.5 text-[9px] font-medium text-warning">
              <Compass size={10} aria-hidden="true" />
              {t.playthrough.traveling}
            </span>
          )}
          {hasChildren && (
            <button
              type="button"
              aria-expanded={!isCollapsed}
              aria-label={isCollapsed ? t.map.tree.expandNode : t.map.tree.collapseNode}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCollapse(node._id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-surface-2 px-0.5 text-[9px] font-medium text-ink-2 hover:text-ink"
            >
              {isCollapsed ? (
                <>
                  <Plus size={11} aria-hidden="true" />
                  <span>{hiddenDescendantCount}</span>
                </>
              ) : (
                <Minus size={11} aria-hidden="true" />
              )}
            </button>
          )}
        </span>
      </div>

      <p className={`truncate text-sm font-medium ${masked ? 'italic text-ink-2' : 'text-ink'}`}>
        {masked ? t.map.status.undiscovered : node.name}
      </p>

      {masked ? (
        <p className="line-clamp-2 text-[11px] leading-snug text-ink-2/70">{t.map.tree.undiscoveredHint}</p>
      ) : node.description ? (
        <p className="line-clamp-2 text-[11px] leading-snug text-ink-2/80">{node.description}</p>
      ) : (
        <p className="text-[11px] italic leading-snug text-ink-2/50">{t.map.tree.noDescription}</p>
      )}

      {!masked && typeof node.area === 'number' && node.area > 0 && (
        <p className="mt-auto text-[10px] text-ink-2/60">
          {t.map.tree.area}: {Math.round(node.area)} {node.areaUnit || 'km²'}
        </p>
      )}
    </div>
  );
});
