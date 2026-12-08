import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './map-canvas.css';
import {
  ChevronsUpDown,
  ChevronsDownUp,
  LocateFixed,
  Maximize,
  Minus,
  Plus,
  Search,
} from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { MapNode } from '../../services/mapApi';
import { MapNodeCard, type MapFlowNode } from './MapNodeCard';
import {
  MAP_CARD_HEIGHT,
  MAP_CARD_WIDTH,
  ancestorsOf,
  buildMapTreeModel,
  defaultCollapsedIds,
  layoutMapTree,
} from './mapTreeLayout';

export interface MapLocateRequest {
  id: string;
  seq: number;
}

interface MapTreeCanvasProps {
  nodes: MapNode[];
  currentNodeId: string | null;
  travelToId: string | null;
  selectedNodeId: string | null;
  locateRequest: MapLocateRequest | null;
  onSelectNode: (id: string | null) => void;
  /** Playthrough view masks undiscovered nodes; the world customiser (author
   *  view) passes false so every node shows its real name. */
  maskUndiscovered?: boolean;
  /** Customiser starts fully expanded; playthrough starts on the current path. */
  defaultExpandAll?: boolean;
}

const nodeTypes = { mapNode: MapNodeCard };

const toolbarBtnClass =
  'inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-2/80 text-ink-2 transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-accent';

/**
 * Read-only tree overview canvas for the playthrough map. Pan/zoom via
 * React Flow; nodes are fixed-position cards (no dragging). First view fits
 * the visible tree; by default only the path to the current node is expanded.
 */
export function MapTreeCanvas(props: MapTreeCanvasProps) {
  return (
    <ReactFlowProvider>
      <MapTreeCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function MapTreeCanvasInner({ nodes, currentNodeId, travelToId, selectedNodeId, locateRequest, onSelectNode, maskUndiscovered = true, defaultExpandAll = false }: MapTreeCanvasProps) {
  const t = useTranslation();
  const rf = useReactFlow();
  const model = useMemo(() => buildMapTreeModel(nodes, { maskUndiscovered }), [nodes, maskUndiscovered]);
  const [collapsedRaw, setCollapsedRaw] = useState<ReadonlySet<string>>(() =>
    defaultExpandAll ? new Set<string>() : defaultCollapsedIds(model, currentNodeId),
  );
  const [query, setQuery] = useState('');

  // Effective collapsed set: prune ids that vanished after a data refresh.
  const collapsed = useMemo(
    () => new Set([...collapsedRaw].filter((id) => model.parentOf.has(id))),
    [collapsedRaw, model],
  );

  const toggleCollapse = useCallback((id: string) => {
    setCollapsedRaw((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openAncestors = useCallback(
    (base: ReadonlySet<string>, id: string): Set<string> => {
      const next = new Set(base);
      for (const anc of ancestorsOf(model, id)) next.delete(anc);
      return next;
    },
    [model],
  );

  // Selecting a node (card click / search / modal chip) reveals its path.
  // Adjust state during render (prop-change pattern) instead of an effect.
  const [prevSelectedId, setPrevSelectedId] = useState<string | null>(selectedNodeId);
  if (selectedNodeId !== prevSelectedId) {
    setPrevSelectedId(selectedNodeId);
    if (selectedNodeId) {
      setCollapsedRaw((prev) => openAncestors(prev, selectedNodeId));
    }
  }

  // External locate requests (detail modal "Locate on map"): expand during
  // render, center in an effect (external system) guarded by seq.
  const [prevLocateSeq, setPrevLocateSeq] = useState(0);
  if (locateRequest && locateRequest.seq !== prevLocateSeq) {
    setPrevLocateSeq(locateRequest.seq);
    setCollapsedRaw((prev) => openAncestors(prev, locateRequest.id));
  }
  const centeredSeq = useRef(0);
  useEffect(() => {
    if (!locateRequest || locateRequest.seq === centeredSeq.current) return;
    centeredSeq.current = locateRequest.seq;
    const target = layoutMapTree(nodes, openAncestors(collapsed, locateRequest.id), { maskUndiscovered }).positions.get(locateRequest.id);
    if (target) {
      void rf.setCenter(target.x + MAP_CARD_WIDTH / 2, target.y + MAP_CARD_HEIGHT / 2, {
        zoom: Math.max(rf.getZoom(), 0.9),
        duration: 400,
      });
    }
  }, [locateRequest, nodes, collapsed, openAncestors, rf, maskUndiscovered]);

  const expandAll = useCallback(() => setCollapsedRaw(new Set()), []);
  const collapseAll = useCallback(() => {
    setCollapsedRaw(new Set([...model.childrenOf.entries()].filter(([, kids]) => kids.length > 0).map(([id]) => id)));
  }, [model]);

  const layout = useMemo(() => layoutMapTree(nodes, collapsed, { maskUndiscovered }), [nodes, collapsed, maskUndiscovered]);

  const focusNode = useCallback(
    (id: string, openDetail: boolean) => {
      const next = openAncestors(collapsed, id);
      setCollapsedRaw(next);
      const target = layoutMapTree(nodes, next, { maskUndiscovered }).positions.get(id);
      if (target) {
        void rf.setCenter(target.x + MAP_CARD_WIDTH / 2, target.y + MAP_CARD_HEIGHT / 2, {
          zoom: Math.max(rf.getZoom(), 0.9),
          duration: 400,
        });
      }
      onSelectNode(openDetail ? id : null);
    },
    [collapsed, nodes, openAncestors, onSelectNode, rf, maskUndiscovered],
  );

  const fitAll = useCallback(() => {
    void rf.fitView({ padding: 0.08, maxZoom: 1, duration: 300 });
  }, [rf]);

  // Zoom anchored on the selected (or current) node: that node stays pinned
  // at its screen position instead of the whole view drifting toward the
  // viewport center. Falls back to viewport-center zoom without an anchor.
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomAnchored = useCallback(
    (factor: number) => {
      const vp = rf.getViewport();
      const targetZoom = Math.min(2, Math.max(0.05, vp.zoom * factor));
      if (targetZoom === vp.zoom) return;
      const anchorId =
        selectedNodeId && layout.positions.has(selectedNodeId)
          ? selectedNodeId
          : currentNodeId && layout.positions.has(currentNodeId)
            ? currentNodeId
            : null;
      const anchorPos = anchorId ? layout.positions.get(anchorId) : undefined;
      if (anchorPos) {
        const flow = { x: anchorPos.x + MAP_CARD_WIDTH / 2, y: anchorPos.y + MAP_CARD_HEIGHT / 2 };
        const screenPt = { x: vp.x + flow.x * vp.zoom, y: vp.y + flow.y * vp.zoom };
        void rf.setViewport(
          { x: screenPt.x - flow.x * targetZoom, y: screenPt.y - flow.y * targetZoom, zoom: targetZoom },
          { duration: 200 },
        );
        return;
      }
      const rect = containerRef.current?.getBoundingClientRect();
      const centerFlow = rect
        ? rf.screenToFlowPosition({ x: rect.width / 2, y: rect.height / 2 })
        : { x: 0, y: 0 };
      void rf.setViewport(
        {
          x: rect ? rect.width / 2 - centerFlow.x * targetZoom : vp.x,
          y: rect ? rect.height / 2 - centerFlow.y * targetZoom : vp.y,
          zoom: targetZoom,
        },
        { duration: 200 },
      );
    },
    [rf, layout, selectedNodeId, currentNodeId],
  );

  const didFit = useRef(false);

  const flowNodes = useMemo<MapFlowNode[]>(
    () =>
      layout.visible.map(({ node }) => ({
        id: node._id,
        type: 'mapNode',
        position: layout.positions.get(node._id) ?? { x: 0, y: 0 },
        selected: node._id === selectedNodeId,
        data: {
          node,
          masked: maskUndiscovered && node.status === 'undiscovered',
          isCurrent: node._id === currentNodeId,
          isTravelDest: node._id === travelToId,
          isCollapsed: collapsed.has(node._id),
          hasChildren: (model.childrenOf.get(node._id) ?? []).length > 0,
          hiddenDescendantCount: layout.hiddenDescendantCount.get(node._id) ?? 0,
          onToggleCollapse: toggleCollapse,
        },
      })),
    [layout, selectedNodeId, currentNodeId, travelToId, collapsed, model, toggleCollapse, maskUndiscovered],
  );

  const flowEdges = useMemo<Edge[]>(
    () =>
      layout.links.map((l) => ({
        id: `${l.source}->${l.target}`,
        source: l.source,
        target: l.target,
        type: 'smoothstep',
      })),
    [layout],
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return nodes
      .filter(
        (n) =>
          model.parentOf.has(n._id) &&
          (!maskUndiscovered || n.status !== 'undiscovered') &&
          n.name.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query, nodes, model, maskUndiscovered]);

  return (
    <div ref={containerRef} className="relative h-full w-full touch-none">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onInit={(instance) => {
          // One-time fit only — never refit on later nodes/selection changes,
          // which made zoom/pan views snap back (view drift while interacting).
          if (!didFit.current) {
            didFit.current = true;
            void instance.fitView({ padding: 0.08, maxZoom: 1, duration: 250 });
          }
        }}
        minZoom={0.05}
        maxZoom={2}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnDrag
        zoomOnScroll
        zoomOnPinch
        zoomOnDoubleClick={false}
        onlyRenderVisibleElements
        onNodeClick={(_, node) => onSelectNode(node.id)}
        onPaneClick={() => onSelectNode(null)}
      >
        <Background gap={24} size={1.5} color="var(--line)" />
      </ReactFlow>

      <div className="absolute left-3 top-3 z-10 flex w-44 flex-col gap-2 sm:w-60">
        <div className="relative">
          <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-2/60" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchResults.length > 0) {
                const first = searchResults[0]!;
                setQuery('');
                focusNode(first._id, true);
              }
            }}
            placeholder={t.map.tree.searchPlaceholder}
            aria-label={t.map.tree.searchPlaceholder}
            className="min-h-[40px] w-full rounded-xl border border-line bg-surface/90 py-2 pl-9 pr-3 text-sm text-ink shadow-sm backdrop-blur focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          {query.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
              {searchResults.length === 0 ? (
                <p className="px-3 py-2 text-xs text-ink-2">{t.map.tree.searchNoResults}</p>
              ) : (
                searchResults.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      focusNode(n._id, true);
                    }}
                    className="block w-full truncate px-3 py-2 text-left text-sm text-ink hover:bg-surface-2"
                  >
                    {n.name}
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-line bg-surface/90 p-1.5 shadow-sm backdrop-blur" role="toolbar" aria-label={t.map.tree.fitView}>
          <button type="button" className={toolbarBtnClass} aria-label={t.map.tree.fitView} title={t.map.tree.fitView} onClick={fitAll}>
            <Maximize size={17} aria-hidden="true" />
          </button>
          <button type="button" className={toolbarBtnClass} aria-label={t.map.tree.zoomIn} title={t.map.tree.zoomIn} onClick={() => zoomAnchored(1.25)}>
            <Plus size={17} aria-hidden="true" />
          </button>
          <button type="button" className={toolbarBtnClass} aria-label={t.map.tree.zoomOut} title={t.map.tree.zoomOut} onClick={() => zoomAnchored(0.8)}>
            <Minus size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={toolbarBtnClass}
            aria-label={t.map.tree.locateCurrent}
            title={t.map.tree.locateCurrent}
            disabled={!currentNodeId || !model.parentOf.has(currentNodeId)}
            onClick={() => currentNodeId && focusNode(currentNodeId, false)}
          >
            <LocateFixed size={17} aria-hidden="true" />
          </button>
          <button type="button" className={toolbarBtnClass} aria-label={t.map.tree.expandAll} title={t.map.tree.expandAll} onClick={expandAll}>
            <ChevronsUpDown size={17} aria-hidden="true" />
          </button>
          <button type="button" className={toolbarBtnClass} aria-label={t.map.tree.collapseAll} title={t.map.tree.collapseAll} onClick={collapseAll}>
            <ChevronsDownUp size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
