import {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect,
} from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  Maximize2,
  GitBranch,
  ChevronDown,
  AlertCircle,
  Layers,
} from 'lucide-react';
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
  resolveEdgeAnchor,
  arcLabel,
  truncateLabel,
} from '../components/fate/fateThreads.contract';
import { FATE_THREAD_TOKENS, FATE_THREAD_SWATCH_CLASS } from '../components/fate/fateThreadTokens';

// ── Layout constants ──
const NODE_WIDTH = 180;
const NODE_HEIGHT = 80;
const H_SPACING = 220;
const V_SPACING = 130;
const ARC_GAP = 60;
const PADDING = 60;

/** Ghost-stub geometry, fed to `resolveEdgeAnchor`. */
const EDGE_DIMS = {
  nodeWidth: NODE_WIDTH,
  nodeHeight: NODE_HEIGHT,
  ghostStubDx: 150,
  ghostStubDy: 26,
} as const;

// ── Helpers ──

interface LayoutNode {
  node: ThreadNode;
  x: number;
  y: number;
}

/** Active mobile gesture: one finger pans, two fingers pinch-zoom. */
type TouchGesture =
  | { mode: 'pan'; startX: number; startY: number; panX: number; panY: number }
  | {
      mode: 'pinch';
      initialDistance: number;
      initialScale: number;
      centerX: number;
      centerY: number;
      panX: number;
      panY: number;
    };

interface ArcInfo {
  arcId: string;
  arcIndex: number;
  label: string;
  y: number;
  height: number;
}

function buildLayout(
  graph: { nodes: ThreadNode[] } | null,
  selectedArcId: string | null,
): { nodes: LayoutNode[]; arcs: ArcInfo[]; contentWidth: number; contentHeight: number } {
  if (!graph || !graph.nodes.length) {
    return { nodes: [], arcs: [], contentWidth: 0, contentHeight: 0 };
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

  const contentWidth =
    layoutNodes.length > 0
      ? Math.max(...layoutNodes.map((n) => n.x + NODE_WIDTH)) + PADDING
      : PADDING;
  const contentHeight =
    layoutNodes.length > 0
      ? Math.max(...layoutNodes.map((n) => n.y + NODE_HEIGHT)) + PADDING
      : PADDING;

  return { nodes: layoutNodes, arcs: arcInfos, contentWidth, contentHeight };
}

// ── Main component ──

export default function FateThreadsPage() {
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

  // ── Viewport state ──
  const [scale, setScale] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const hasDraggedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const arcTriggerRef = useRef<HTMLButtonElement>(null);
  const arcMenuRef = useRef<HTMLDivElement>(null);
  const touchGestureRef = useRef<TouchGesture | null>(null);
  // Native touch/wheel listeners read the latest viewport values without
  // re-registering on every pan; state still drives rendering.
  const viewRef = useRef({ scale, panX, panY });
  useEffect(() => {
    viewRef.current = { scale, panX, panY };
  }, [scale, panX, panY]);

  // ── Selection ──
  const [selectedNode, setSelectedNode] = useState<ThreadNode | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [peekModalOpen, setPeekModalOpen] = useState(false);

  // ── Viewport dimensions (for minimap) ──
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // ── Arc filter ──
  const [selectedArcId, setSelectedArcId] = useState<string | null>(null);
  const [arcDropdownOpen, setArcDropdownOpen] = useState(false);

  // ── Layout ──
  const { nodes: layoutNodes, arcs, contentWidth, contentHeight } = useMemo(
    () => buildLayout(graph, selectedArcId),
    [graph, selectedArcId],
  );

  // Build node position lookup (by node.id)
  const nodePosMap = useMemo(() => {
    const map = new Map<string, LayoutNode>();
    for (const ln of layoutNodes) {
      map.set(ln.node.id, ln);
    }
    return map;
  }, [layoutNodes]);

  // Edge anchors: real node centres, plus ghost stubs for branches that were
  // never written (their `to` is a synthetic id with no matching node).
  const edgeAnchors = useMemo(
    () =>
      layoutNodes.map((ln) => ({ id: ln.node.id, x: ln.x, y: ln.y })),
    [layoutNodes],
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

  // ── Zoom / pan ──
  const clampScale = useCallback((s: number) => Math.min(3, Math.max(0.2, s)), []);

  // React attaches wheel/touch listeners as passive, so preventDefault() in a
  // synthetic handler cannot stop page zoom/scroll. Register natively instead.
  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const { scale: currentScale, panX: currentPanX, panY: currentPanY } = viewRef.current;
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const newScale = clampScale(currentScale * delta);

      // Zoom toward mouse position
      const newPanX = mouseX - (mouseX - currentPanX) * (newScale / currentScale);
      const newPanY = mouseY - (mouseY - currentPanY) * (newScale / currentScale);

      setScale(newScale);
      setPanX(newPanX);
      setPanY(newPanY);
    },
    [clampScale],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  // ── Touch pan / pinch-zoom ──
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const touchDistance = (a: Touch, b: Touch) =>
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const touchCenter = (a: Touch, b: Touch) => ({
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
    });

    const onTouchStart = (e: TouchEvent) => {
      // Controls (zoom buttons, arc menu) keep their native behaviour.
      if ((e.target as Element).closest('button')) return;
      const { scale: currentScale, panX, panY } = viewRef.current;
      if (e.touches.length === 1) {
        const finger = e.touches[0]!;
        hasDraggedRef.current = false;
        touchGestureRef.current = {
          mode: 'pan',
          startX: finger.clientX,
          startY: finger.clientY,
          panX,
          panY,
        };
      } else if (e.touches.length >= 2) {
        hasDraggedRef.current = true;
        const [a, b] = [e.touches[0]!, e.touches[1]!];
        const center = touchCenter(a, b);
        touchGestureRef.current = {
          mode: 'pinch',
          initialDistance: Math.max(1, touchDistance(a, b)),
          initialScale: currentScale,
          centerX: center.x,
          centerY: center.y,
          panX,
          panY,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const gesture = touchGestureRef.current;
      if (!gesture) return;
      const rect = el.getBoundingClientRect();

      if (gesture.mode === 'pan' && e.touches.length === 1) {
        const finger = e.touches[0]!;
        const dx = finger.clientX - gesture.startX;
        const dy = finger.clientY - gesture.startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasDraggedRef.current = true;
        e.preventDefault();
        setPanX(gesture.panX + dx);
        setPanY(gesture.panY + dy);
      } else if (gesture.mode === 'pinch' && e.touches.length >= 2) {
        e.preventDefault();
        const [a, b] = [e.touches[0]!, e.touches[1]!];
        const distance = Math.max(1, touchDistance(a, b));
        const center = touchCenter(a, b);
        const newScale = clampScale(gesture.initialScale * (distance / gesture.initialDistance));
        const ratio = newScale / gesture.initialScale;
        // Zoom toward the pinch centre, expressed in container coordinates.
        const cx = center.x - rect.left;
        const cy = center.y - rect.top;
        setScale(newScale);
        setPanX(cx - (cx - gesture.panX) * ratio);
        setPanY(cy - (cy - gesture.panY) * ratio);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        touchGestureRef.current = null;
        return;
      }
      // If one finger remains after a pinch, continue panning from there.
      if (touchGestureRef.current?.mode === 'pinch' && e.touches.length === 1) {
        const finger = e.touches[0]!;
        touchGestureRef.current = {
          mode: 'pan',
          startX: finger.clientX,
          startY: finger.clientY,
          panX: viewRef.current.panX,
          panY: viewRef.current.panY,
        };
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [clampScale]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      // Only pan with left button on background
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      // Don't start drag if clicking a node or control
      if (target.closest('[data-node]') || target.closest('[data-edge]') || target.closest('button')) {
        return;
      }
      setIsDragging(true);
      hasDraggedRef.current = false;
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX,
        panY,
      };
    },
    [panX, panY],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        hasDraggedRef.current = true;
      }
      setPanX(dragStartRef.current.panX + dx);
      setPanY(dragStartRef.current.panY + dy);
    },
    [isDragging],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const handleGlobalUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleGlobalUp);
    return () => window.removeEventListener('mouseup', handleGlobalUp);
  }, [isDragging]);

  // ── Node click ──
  const handleNodeClick = useCallback(
    (node: ThreadNode) => {
      if (hasDraggedRef.current) return;
      setSelectedNode(node);
      setPanelOpen(true);
    },
    [],
  );

  // ── Edge click (ghost peek) ──
  const handleEdgeClick = useCallback(
    (edge: ThreadEdge) => {
      if (hasDraggedRef.current || edge.isChosen) return;
      if (!graph) return;

      const sourceNode = resolveSourceChapter(graph.nodes, edge);
      if (!sourceNode) return;

      // chapterId + choiceIndex both come from the real payload (W4-S02
      // must-do), not a hard-coded constant.
      setPeekModalOpen(true);
      peekGhostThread(sourceNode.chapterId, resolveChoiceIndex(graph.edges, edge));
    },
    [graph, peekGhostThread],
  );

  // ── Zoom controls ──
  const zoomIn = useCallback(() => {
    setScale((s) => clampScale(s * 1.25));
  }, [clampScale]);

  const zoomOut = useCallback(() => {
    setScale((s) => clampScale(s * 0.8));
  }, [clampScale]);

  const fitToView = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || contentWidth === 0 || contentHeight === 0) return;

    const pad = 40;
    const scaleX = (rect.width - pad * 2) / contentWidth;
    const scaleY = (rect.height - pad * 2) / contentHeight;
    const newScale = clampScale(Math.min(scaleX, scaleY, 1.5));

    const centerX = contentWidth / 2;
    const centerY = contentHeight / 2;

    setScale(newScale);
    setPanX(rect.width / 2 - centerX * newScale);
    setPanY(rect.height / 2 - centerY * newScale);
  }, [contentWidth, contentHeight, clampScale]);

  // Auto-fit on first load
  const hasFitted = useRef(false);
  useEffect(() => {
    if (!hasFitted.current && layoutNodes.length > 0) {
      hasFitted.current = true;
      // Small delay to ensure container has dimensions
      const timer = setTimeout(() => fitToView(), 100);
      return () => clearTimeout(timer);
    }
  }, [layoutNodes.length, fitToView]);

  // ── Minimap ──
  const minimapWidth = 180;
  const minimapHeight = 120;
  const minimapScale = useMemo(() => {
    if (contentWidth === 0 || contentHeight === 0) return 1;
    const sx = (minimapWidth - 16) / contentWidth;
    const sy = (minimapHeight - 16) / contentHeight;
    return Math.min(sx, sy);
  }, [contentWidth, contentHeight]);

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

  // TopNav is h-16 (4rem) and /play/:id adds a PlaythroughContextBar (~4rem).
  // On small screens the fixed MobileContextNav is accounted for by the
  // shell's bottom padding, so the canvas flows with a min-height instead of
  // a hard viewport clamp. dvh keeps mobile browser chrome from cropping it.
  return (
    <div className="flex flex-col min-h-[calc(100dvh-4rem)] md:h-[calc(100dvh-8rem)]">
      {/* ── Header ── */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-line bg-surface-2/60">
        <div className="flex items-center gap-3 min-w-0">
          {/* W4-S02 / FE-02: a real route target, not history.back(). */}
          <Link
            to={resolveBackTarget(playthroughId)}
            aria-label={t.fateThreads.back}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-ink-2 hover:text-ink hover:bg-surface transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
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

      {/* ── Graph canvas ── */}
      <div
        ref={containerRef}
        className="flex-1 relative overflow-hidden bg-bg cursor-grab active:cursor-grabbing touch-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <svg className="absolute inset-0 w-full h-full" style={{ pointerEvents: 'none' }}>
          <g
            transform={`translate(${panX}, ${panY}) scale(${scale})`}
            style={{ pointerEvents: 'auto' }}
          >
            {/* ── Arc labels ── */}
            {arcs.map((arc) => (
              <g key={arc.arcId}>
                <rect
                  x={0}
                  y={arc.y - 8}
                  width={contentWidth}
                  height={arc.height + 16}
                  rx={6}
                  fill="transparent"
                  stroke={FATE_THREAD_TOKENS.minimapFrame}
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                <text
                  x={8}
                  y={arc.y + 14}
                  fill="currentColor"
                  className="text-ink-2 text-xs font-semibold"
                >
                  {t.fateThreads.arcLabel.replace('{index}', arc.label)}
                </text>
              </g>
            ))}

            {/* ── Edges ── */}
            {fateGraph.edges.map((edge) => {
              const from = nodePosMap.get(edge.from);
              if (!from) return null;

              // Real chapters and ghost (never-written) branches both need a
              // visible target, or the peek gesture is unreachable.
              const anchor = resolveEdgeAnchor(edgeAnchors, fateGraph.edges, edge, EDGE_DIMS);
              if (!anchor) return null;

              const x1 = from.x + NODE_WIDTH / 2;
              const y1 = from.y + NODE_HEIGHT / 2;
              const x2 = anchor.x;
              const y2 = anchor.y;

              return (
                <g key={`${edge.from}-${edge.to}`} data-edge>
                  {/* Hit area for ghost edges */}
                  {!edge.isChosen && (
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="transparent"
                      strokeWidth={16}
                      role="button"
                      tabIndex={0}
                      aria-label={t.fateThreads.peekEdgeLabel.replace('{from}', from.node.title)}
                      className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      onClick={() => handleEdgeClick(edge)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleEdgeClick(edge);
                        }
                      }}
                    />
                  )}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={edge.isChosen ? FATE_THREAD_TOKENS.chosen : FATE_THREAD_TOKENS.inactive}
                    strokeWidth={edge.isChosen ? 2.5 : 1.5}
                    strokeDasharray={edge.isChosen ? undefined : '6 4'}
                    strokeLinecap="round"
                    className={
                      edge.isChosen
                        ? ''
                        : 'cursor-pointer hover:stroke-ink transition-colors duration-fast motion-reduce:transition-none'
                    }
                    onClick={
                      edge.isChosen
                        ? undefined
                        : () => handleEdgeClick(edge)
                    }
                  />
                  {/* Arrowhead for chosen edges */}
                  {edge.isChosen && (
                    <polygon
                      points={`${x2 - 5},${y2 - 8} ${x2},${y2} ${x2 + 5},${y2 - 8}`}
                      fill={FATE_THREAD_TOKENS.chosen}
                    />
                  )}
                </g>
              );
            })}

            {/* ── Nodes ── */}
            {layoutNodes.map((ln) => {
              const isCurrent = ln.node.isCurrentPath;
              const bgColor = isCurrent ? 'var(--accent-soft)' : 'var(--surface)';
              const borderColor = isCurrent ? FATE_THREAD_TOKENS.current : FATE_THREAD_TOKENS.other;
              const textColor = isCurrent ? FATE_THREAD_TOKENS.textCurrent : 'var(--ink)';
              const subtitleColor = isCurrent ? FATE_THREAD_TOKENS.currentSub : FATE_THREAD_TOKENS.inactive;

              const title = truncateLabel(ln.node.title, 28);
              const summary = truncateLabel(ln.node.summary, 50);

              return (
                <g
                  key={ln.node.id}
                  data-node
                  role="button"
                  tabIndex={0}
                  aria-label={t.fateThreads.nodeLabel.replace('{title}', ln.node.title)}
                  className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  onClick={() => handleNodeClick(ln.node)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNodeClick(ln.node);
                    }
                  }}
                >
                  <rect
                    x={ln.x}
                    y={ln.y}
                    width={NODE_WIDTH}
                    height={NODE_HEIGHT}
                    rx={8}
                    fill={bgColor}
                    stroke={borderColor}
                    strokeWidth={isCurrent ? 2 : 1}
                    className="transition-colors duration-fast motion-reduce:transition-none hover:brightness-110"
                  />
                  <text
                    x={ln.x + NODE_WIDTH / 2}
                    y={ln.y + 24}
                    textAnchor="middle"
                    fill={textColor}
                    className="text-xs font-semibold"
                    style={{ pointerEvents: 'none' }}
                  >
                    {title}
                  </text>
                  {summary && (
                    <text
                      x={ln.x + NODE_WIDTH / 2}
                      y={ln.y + 48}
                      textAnchor="middle"
                      fill={subtitleColor}
                      className="text-[10px]"
                      style={{ pointerEvents: 'none' }}
                    >
                      {summary}
                    </text>
                  )}
                  {isCurrent && (
                    <circle
                      cx={ln.x + NODE_WIDTH - 12}
                      cy={ln.y + 12}
                      r={4}
                      fill={FATE_THREAD_TOKENS.chosen}
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* ── Zoom controls ── */}
        <div className="absolute bottom-6 left-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={zoomIn}
            aria-label={t.fateThreads.zoomIn}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-surface border border-line text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ZoomIn size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={zoomOut}
            aria-label={t.fateThreads.zoomOut}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-surface border border-line text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ZoomOut size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitToView}
            aria-label={t.fateThreads.fitToView}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-surface border border-line text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Maximize2 size={18} aria-hidden="true" />
          </button>
        </div>

        {/* ── Minimap ── */}
        <div className="absolute bottom-6 right-6 rounded-lg border border-line bg-surface overflow-hidden shadow-sm">
          <svg
            role="presentation"
            aria-hidden="true"
            focusable="false"
            width={minimapWidth}
            height={minimapHeight}
            viewBox={`0 0 ${minimapWidth} ${minimapHeight}`}
          >
            <rect
              x={0}
              y={0}
              width={minimapWidth}
              height={minimapHeight}
              fill="var(--surface-2)"
            />
            {/* All nodes */}
            {layoutNodes.map((ln) => {
              const mx = 8 + ln.x * minimapScale;
              const my = 8 + ln.y * minimapScale;
              const mw = NODE_WIDTH * minimapScale;
              const mh = NODE_HEIGHT * minimapScale;
              return (
                <rect
                  key={ln.node.id}
                  x={mx}
                  y={my}
                  width={Math.max(mw, 1.5)}
                  height={Math.max(mh, 1.5)}
                  rx={1}
                  fill={ln.node.isCurrentPath ? FATE_THREAD_TOKENS.current : FATE_THREAD_TOKENS.other}
                  opacity={0.7}
                />
              );
            })}
            {/* Viewport indicator */}
            {viewportSize.width > 0 && viewportSize.height > 0 && (
              <rect
                x={8 + (-panX / scale) * minimapScale}
                y={8 + (-panY / scale) * minimapScale}
                width={
                  (viewportSize.width / scale) * minimapScale
                }
                height={
                  (viewportSize.height / scale) * minimapScale
                }
                fill="none"
                stroke={FATE_THREAD_TOKENS.chosen}
                strokeWidth={1.5}
                rx={2}
              />
            )}
          </svg>
        </div>

        {/* Mobile legend (shown below sm breakpoint) */}
        <div className="absolute top-3 left-3 sm:hidden flex gap-3 text-[10px] text-ink-2 bg-surface/90 rounded-lg px-3 py-1.5 border border-line">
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