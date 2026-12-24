import {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
} from 'react';
import { useParams } from 'react-router-dom';
import {
  GitBranch,
  ChevronDown,
  AlertCircle,
  Layers,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '../components/map/map-canvas.css';
import { Spinner } from '../design-system/Spinner';
import { Button } from '../design-system';
import { useFateThreads } from '../hooks/useFateThreads';
import { PeekModal } from '../components/fate/PeekModal';
import { ChapterDetailPanel } from '../components/fate/ChapterDetailPanel';
import { useTranslation } from '../i18n';
import type { ThreadNode, ThreadEdge } from '../services/fateThreadsApi';
import {
  resolveBackTarget,
  resolveChoiceIndex,
  resolveSourceChapter,
  arcLabel,
  truncateLabel,
} from '../components/fate/fateThreads.contract';
import { FATE_THREAD_SWATCH_CLASS } from '../components/fate/fateThreadTokens';

// ── Layout constants ──
const NODE_WIDTH = 180;
const NODE_HEIGHT = 80;
const H_SPACING = 220;
const V_SPACING = 130;
const ARC_GAP = 60;
const PADDING = 60;

/** Ghost-stub geometry: a never-written branch ends in a short dashed stub. */
const GHOST_STUB_DX = 150;
const GHOST_STUB_DY = 26;

interface ArcInfo {
  arcId: string;
  arcIndex: number;
  label: string;
  y: number;
  height: number;
}

interface LayoutNode {
  node: ThreadNode;
  x: number;
  y: number;
}

function buildLayout(
  graph: { nodes: ThreadNode[] } | null,
  selectedArcId: string | null,
): { nodes: LayoutNode[]; arcs: ArcInfo[] } {
  if (!graph || !graph.nodes.length) {
    return { nodes: [], arcs: [] };
  }

  const filtered = selectedArcId
    ? graph.nodes.filter((n) => n.arcId === selectedArcId)
    : graph.nodes;

  // Group by arcId
  const arcMap = new Map<string, ThreadNode[]>();
  for (const n of filtered) {
    const list = arcMap.get(n.arcId) || [];
    list.push(n);
    arcMap.set(n.arcId, list);
  }

  // Sort arcs by arcIndex
  const sortedArcs = Array.from(arcMap.entries())
    .map(([arcId, nodes]) => ({
      arcId,
      arcIndex: nodes[0]!.arcIndex,
      nodes,
    }))
    .sort((a, b) => a.arcIndex - b.arcIndex);

  const layoutNodes: LayoutNode[] = [];
  const arcInfos: ArcInfo[] = [];
  let currentY = PADDING;

  for (const arc of sortedArcs) {
    // Group by depth
    const depthMap = new Map<number, ThreadNode[]>();
    for (const n of arc.nodes) {
      const list = depthMap.get(n.depth) || [];
      list.push(n);
      depthMap.set(n.depth, list);
    }
    const depths = Array.from(depthMap.keys()).sort((a, b) => a - b);

    let maxNodesInDepth = 0;
    for (const [, ns] of depthMap) {
      if (ns.length > maxNodesInDepth) maxNodesInDepth = ns.length;
    }

    const arcStartY = currentY;

    for (const depth of depths) {
      const atDepth = depthMap.get(depth)!.sort(
        (a, b) => a.chapterIndex - b.chapterIndex,
      );
      for (let i = 0; i < atDepth.length; i++) {
        const node = atDepth[i]!;
        layoutNodes.push({
          node,
          x: PADDING + depth * H_SPACING,
          y: currentY + i * V_SPACING,
        });
      }
    }

    const arcHeight = Math.max(maxNodesInDepth * V_SPACING, V_SPACING) + 40;
    arcInfos.push({
      arcId: arc.arcId,
      arcIndex: arc.arcIndex,
      label: arcLabel(arc.arcIndex),
      y: arcStartY,
      height: arcHeight,
    });

    currentY += arcHeight + ARC_GAP;
  }

  return { nodes: layoutNodes, arcs: arcInfos };
}

/** Where a ghost edge's stub ends: fanned out by ordinal per source node. */
function ghostStubTarget(
  layoutNodes: LayoutNode[],
  edges: ThreadEdge[],
  edge: ThreadEdge,
): { x: number; y: number } | null {
  const source = layoutNodes.find((n) => n.node.id === edge.from);
  if (!source) return null;
  const ghostsFromSource = edges.filter(
    (e) => e.from === edge.from && !layoutNodes.some((n) => n.node.id === e.to),
  );
  const ordinal = Math.max(ghostsFromSource.findIndex((e) => e.to === edge.to), 0);
  return {
    x: source.x + NODE_WIDTH + GHOST_STUB_DX,
    y: source.y + NODE_HEIGHT / 2 + ordinal * GHOST_STUB_DY,
  };
}

// ── React Flow node card ──

interface FateNodeData {
  [key: string]: unknown;
  thread: ThreadNode;
  isCurrent: boolean;
  onSelect?: (node: ThreadNode) => void;
}

function FateNodeCard({ data, selected }: NodeProps<Node<FateNodeData>>) {
  const thread = data.thread;
  const isCurrent = data.isCurrent;
  const bgColor = isCurrent ? 'var(--accent-soft)' : 'var(--surface)';
  const borderColor = isCurrent ? 'var(--accent)' : 'var(--line)';
  const textColor = 'var(--ink)';
  const subtitleColor = 'var(--ink-2)';

  return (
    <div
      data-node
      role="button"
      tabIndex={0}
      aria-label={`Chapter: ${thread.title}`}
      className={`relative cursor-pointer rounded-lg border px-3 py-2 shadow-sm transition-colors hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        selected ? 'ring-2 ring-accent/70' : ''
      }`}
      style={{
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        background: bgColor,
        borderColor,
      }}
      onClick={() => data.onSelect?.(thread)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          data.onSelect?.(thread);
        }
      }}
    >
      <p className="truncate text-xs font-semibold" style={{ color: textColor }}>
        {truncateLabel(thread.title, 28)}
      </p>
      {thread.summary && (
        <p className="mt-1 line-clamp-2 text-xs leading-snug" style={{ color: subtitleColor }}>
          {truncateLabel(thread.summary, 50)}
        </p>
      )}
      {isCurrent && (
        <span
          className="absolute top-2 right-2 h-2 w-2 rounded-full"
          style={{ background: 'var(--accent)' }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

const nodeTypes = { fateNode: FateNodeCard };

// ── Main component ──

function FateThreadsGraph() {
  const t = useTranslation();
  const { playthroughId } = useParams<{ playthroughId: string }>();
  const {
    graph,
    phase,
    error,
    refetch,
    peekLoading,
    peekResult,
    peekError,
    peekGhostThread,
    clearPeek,
  } = useFateThreads(playthroughId);

  // ── Selection ──
  const [selectedNode, setSelectedNode] = useState<ThreadNode | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [peekModalOpen, setPeekModalOpen] = useState(false);

  // ── Arc filter ──
  const [selectedArcId, setSelectedArcId] = useState<string | null>(null);
  const [arcDropdownOpen, setArcDropdownOpen] = useState(false);

  const arcTriggerRef = useRef<HTMLButtonElement>(null);
  const arcMenuRef = useRef<HTMLDivElement>(null);
  const rf = useReactFlow();

  // ── Layout ──
  const { nodes: layoutNodes, arcs } = useMemo(
    () => buildLayout(graph, selectedArcId),
    [graph, selectedArcId],
  );

  // ── Unique arcs for dropdown ──
  const allArcs = useMemo(() => {
    if (!graph) return [];
    const arcSet = new Map<string, { arcId: string; arcIndex: number }>();
    for (const n of graph.nodes) {
      if (!arcSet.has(n.arcId)) {
        arcSet.set(n.arcId, { arcId: n.arcId, arcIndex: n.arcIndex });
      }
    }
    return Array.from(arcSet.values()).sort((a, b) => a.arcIndex - b.arcIndex);
  }, [graph]);

  // ── Flow model ──
  const flowNodes: Node<Record<string, unknown>>[] = useMemo(
    () =>
      layoutNodes.map((ln) => ({
        id: ln.node.id,
        type: 'fateNode',
        position: { x: ln.x, y: ln.y },
        data: {
          thread: ln.node,
          isCurrent: ln.node.isCurrentPath,
          onSelect: (node: ThreadNode) => {
            setSelectedNode(node);
            setPanelOpen(true);
          },
        },
      })),
    [layoutNodes],
  );

  const flowEdges: Edge[] = useMemo(() => {
    if (!graph) return [];
    const byId = new Map(layoutNodes.map((ln) => [ln.node.id, ln]));
    const result: Edge[] = [];
    for (const edge of graph.edges) {
      const from = byId.get(edge.from);
      const target = byId.get(edge.to);
      const ghost = !edge.isChosen && !target;
      const stub = ghost ? ghostStubTarget(layoutNodes, graph.edges, edge) : null;
      if (!from || (!target && !stub)) continue;
      result.push({
        id: `${edge.from}->${edge.to}`,
        source: edge.from,
        target: edge.to,
        type: 'smoothstep',
        data: { edge },
        style: {
          stroke: edge.isChosen ? 'var(--accent)' : 'var(--ink-2)',
          strokeWidth: edge.isChosen ? 2.5 : 1.5,
          strokeDasharray: edge.isChosen ? undefined : '6 4',
          cursor: edge.isChosen ? 'default' : 'pointer',
        },
        label: edge.isChosen ? undefined : edge.choiceText,
        labelStyle: { fill: 'var(--ink-2)', fontSize: 9 },
        labelBgStyle: { fill: 'var(--surface)', fillOpacity: 0.85 },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      });
    }
    return result;
  }, [graph, layoutNodes]);

  // ── Edge click (ghost peek) ──
  const handleEdgeClick = useCallback(
    (_: unknown, edge: Edge) => {
      if (!graph) return;
      const threadEdge = edge.data?.edge as ThreadEdge | undefined;
      if (!threadEdge || threadEdge.isChosen) return;
      const sourceNode = resolveSourceChapter(graph.nodes, threadEdge);
      if (!sourceNode) return;
      // chapterId + choiceIndex both come from the real payload (W4-S02
      // must-do), not a hard-coded constant.
      setPeekModalOpen(true);
      peekGhostThread(sourceNode.chapterId, resolveChoiceIndex(graph.edges, threadEdge));
    },
    [graph, peekGhostThread],
  );

  // Auto-fit on first load
  const didFit = useRef(false);
  useEffect(() => {
    if (didFit.current || flowNodes.length === 0) return;
    didFit.current = true;
    const timer = setTimeout(() => {
      rf.fitView({ padding: 0.08, maxZoom: 1.5, duration: 250 });
    }, 80);
    return () => clearTimeout(timer);
  }, [flowNodes.length, rf]);

  const zoomBy = useCallback(
    (factor: number) => {
      const vp = rf.getViewport();
      void rf.setViewport(
        { ...vp, zoom: Math.min(3, Math.max(0.2, vp.zoom * factor)) },
        { duration: 200 },
      );
    },
    [rf],
  );
  const fitToView = useCallback(() => {
    rf.fitView({ padding: 0.08, maxZoom: 1.5, duration: 300 });
  }, [rf]);

  // ── Peek close ──
  const handlePeekClose = useCallback(() => {
    setPeekModalOpen(false);
    clearPeek();
  }, [clearPeek]);

  const handlePeekContinue = useCallback(() => {
    setPeekModalOpen(false);
    clearPeek();
  }, [clearPeek]);

  // ── Arc menu: roving focus + focus return ──
  const closeArcMenu = useCallback(() => {
    setArcDropdownOpen(false);
    arcTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!arcDropdownOpen) return;
    arcMenuRef.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
      ?.focus();
  }, [arcDropdownOpen]);

  const handleArcMenuKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeArcMenu();
        return;
      }
      const items = Array.from(
        arcMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
      );
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const focusItem = (next: number) => items[(next + items.length) % items.length]?.focus();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusItem(index + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusItem(index - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        focusItem(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        focusItem(items.length - 1);
      }
    },
    [closeArcMenu],
  );

  // ── Render ──

  // Loading state
  if (phase === 'loading') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <Spinner size="lg" className="w-10 h-10 text-accent" />
          <p className="text-sm text-ink-2">{t.fateThreads.loading}</p>
        </div>
      </div>
    );
  }

  // Error state (a real failure — differs from the empty first-run state)
  if (phase === 'error') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4 text-center">
          <AlertCircle size={40} className="text-danger" aria-hidden="true" />
          <p className="text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={refetch}>
            {t.common.retry}
          </Button>
        </div>
      </div>
    );
  }

  // No data yet — the playthrough exists but has no chapter. This is the
  // expected state before the reader generates chapter 1, NOT an error.
  if (phase === 'no-data') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 px-4 text-center">
        <GitBranch size={40} className="text-ink-2" aria-hidden="true" />
        <div>
          <h1 className="font-display text-2xl text-ink mb-2">{t.fateThreads.emptyTitle}</h1>
          <p className="text-sm text-ink-2 max-w-md">{t.fateThreads.emptySubtitle}</p>
        </div>
        {/* Real URL param — never navigate(-1), which can leave the reader. */}
        <Button variant="secondary" href={resolveBackTarget(playthroughId)}>
          {t.fateThreads.backToReader}
        </Button>
      </div>
    );
  }

  // All three early-return branches above guarantee the graph is non-null
  // from here on, but TypeScript cannot narrow `graph` through a
  // string-valued `phase`, so we bind a local alias for the JSX below.
  const fateGraph = graph;
  if (!fateGraph) return null;

  // Shell offset comes from --shell-offset (TopNav + context segment row);
  // on small screens the fixed MobileContextNav is accounted for by the
  // shell's bottom padding, so the canvas flows with a min-height instead of
  // a hard viewport clamp. dvh keeps mobile browser chrome from cropping it.
  return (
    <div className="flex flex-col min-h-[calc(100dvh-var(--shell-offset))] md:h-[calc(100dvh-var(--shell-offset))]">
      {/* ── Header ── */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-line bg-surface-2/60">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-2xl font-display text-ink flex items-center gap-2">
            <GitBranch size={20} className="text-accent shrink-0" aria-hidden="true" />
            {t.fateThreads.title}
          </h1>
          {fateGraph.metadata && (
            <span className="text-xs text-ink-2">
              {t.fateThreads.metadata
                .replace('{chapters}', String(fateGraph.metadata.totalChapters))
                .replace('{branches}', String(fateGraph.metadata.totalGhostBranches))}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Arc selector */}
          <div className="relative">
            <button
              ref={arcTriggerRef}
              type="button"
              onClick={() => setArcDropdownOpen((v) => !v)}
              aria-expanded={arcDropdownOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 px-3 py-1.5 min-h-[44px] rounded-lg border border-line bg-surface text-sm text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Layers size={14} aria-hidden="true" />
              <span>
                {selectedArcId
                  ? t.fateThreads.arcLabel.replace(
                      '{index}',
                      String(
                        (allArcs.find((a) => a.arcId === selectedArcId)
                          ?.arcIndex ?? 0) + 1,
                      ),
                    )
                  : t.fateThreads.allArcs}
              </span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform duration-fast motion-reduce:transition-none ${
                  arcDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {arcDropdownOpen && (
              <>
                {/* Dismiss layer is a real button so it is keyboard-operable. */}
                <button
                  type="button"
                  className="fixed inset-0 z-10 cursor-default"
                  aria-label={t.fateThreads.close}
                  onClick={closeArcMenu}
                />
                <div
                  ref={arcMenuRef}
                  role="menu"
                  aria-label={t.fateThreads.allArcs}
                  onKeyDown={handleArcMenuKeyDown}
                  className="absolute right-0 top-full mt-1 z-20 w-48 rounded-lg border border-line bg-surface shadow-lg py-1"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSelectedArcId(null);
                      closeArcMenu();
                    }}
                    className={`w-full text-left min-h-[44px] px-3 py-2 text-sm hover:bg-surface-2 transition-colors duration-fast motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                      !selectedArcId ? 'text-accent' : 'text-ink-2'
                    }`}
                  >
                    {t.fateThreads.allArcs}
                  </button>
                  {allArcs.map((arc) => (
                    <button
                      key={arc.arcId}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSelectedArcId(arc.arcId);
                        closeArcMenu();
                      }}
                      className={`w-full text-left min-h-[44px] px-3 py-2 text-sm hover:bg-surface-2 transition-colors duration-fast motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                        selectedArcId === arc.arcId
                          ? 'text-accent'
                          : 'text-ink-2'
                      }`}
                    >
                      {t.fateThreads.arcLabel.replace('{index}', arcLabel(arc.arcIndex))}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Legend */}
          <div className="hidden sm:flex items-center gap-4 text-xs text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded ${FATE_THREAD_SWATCH_CLASS.current}`} aria-hidden="true" />
              {t.fateThreads.currentPath}
            </span>
            <span className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded ${FATE_THREAD_SWATCH_CLASS.ghost}`} aria-hidden="true" />
              {t.fateThreads.unselectedBranch}
            </span>
          </div>
        </div>
      </header>

      {/* ── Graph canvas (React Flow) ── */}
      <div className="flex-1 relative overflow-hidden bg-bg">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onEdgeClick={handleEdgeClick}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag
          zoomOnScroll
          zoomOnPinch
          zoomOnDoubleClick={false}
          minZoom={0.2}
          maxZoom={3}
          onlyRenderVisibleElements
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="var(--line)" />
        </ReactFlow>

        {/* ── Arc band labels (drawn as HTML overlay, aligned to layout y) ── */}
        {arcs.map((arc) => (
          <div
            key={arc.arcId}
            className="pointer-events-none absolute left-3 rounded-md border border-dashed border-line px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-ink-2 bg-surface/70 backdrop-blur-sm"
            style={{ top: arc.y - 8 }}
          >
            {t.fateThreads.arcLabel.replace('{index}', arc.label)}
          </div>
        ))}

        {/* ── Zoom controls (compact, like the map toolbar) ── */}
        <div className="absolute bottom-4 left-3 md:left-6 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
            aria-label={t.fateThreads.zoomIn}
            title={t.fateThreads.zoomIn}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface/90 text-ink-2 shadow-sm backdrop-blur transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ZoomIn size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(0.8)}
            aria-label={t.fateThreads.zoomOut}
            title={t.fateThreads.zoomOut}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface/90 text-ink-2 shadow-sm backdrop-blur transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ZoomOut size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitToView}
            aria-label={t.fateThreads.fitToView}
            title={t.fateThreads.fitToView}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface/90 text-ink-2 shadow-sm backdrop-blur transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Maximize2 size={15} aria-hidden="true" />
          </button>
        </div>

        {/* Mobile legend (shown below sm breakpoint) */}
        <div className="absolute top-3 left-3 sm:hidden flex flex-wrap gap-3 text-xs text-ink-2 bg-surface/90 rounded-lg px-3 py-1.5 border border-line">
          <span className="flex items-center gap-1">
            <span className={`w-2 h-2 rounded-full ${FATE_THREAD_SWATCH_CLASS.current}`} aria-hidden="true" />
            {t.fateThreads.currentPath}
          </span>
          <span className="flex items-center gap-1">
            <span className={`w-2 h-2 rounded-full ${FATE_THREAD_SWATCH_CLASS.ghost}`} aria-hidden="true" />
            {t.fateThreads.unselectedBranch}
          </span>
        </div>
      </div>

      {/* ── Chapter Detail Panel ── */}
      <ChapterDetailPanel
        isOpen={panelOpen}
        node={selectedNode}
        onClose={() => setPanelOpen(false)}
      />

      {/* ── Peek Modal ── */}
      <PeekModal
        isOpen={peekModalOpen}
        onClose={handlePeekClose}
        onContinue={handlePeekContinue}
        peekResult={peekResult}
        isLoading={peekLoading}
        error={peekError}
      />
    </div>
  );
}

/** React Flow needs its provider above any useReactFlow() call; the app
 *  route mounts this wrapper (tests do too). */
export default function FateThreadsPage() {
  return (
    <ReactFlowProvider>
      <FateThreadsGraph />
    </ReactFlowProvider>
  );
}
