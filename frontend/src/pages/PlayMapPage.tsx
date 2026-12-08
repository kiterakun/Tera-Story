import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Compass, RefreshCw } from 'lucide-react';
import { useTranslation } from '../i18n';
import { getPlaythrough } from '../services/playthroughApi';
import { getMapTree, type MapNode } from '../services/mapApi';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { MapTreeCanvas, type MapLocateRequest } from '../components/map/MapTreeCanvas';
import { MapNodeDetailModal } from '../components/map/MapNodeDetailModal';

/**
 * Read-only in-playthrough map overview (/playthroughs/:playthroughId/map).
 * Shows world-level geography plus THIS playthrough's own nodes (backend
 * scope filter via ?playthroughId=) as a pan/zoom tree of place cards.
 * Undiscovered places render as masked "Unknown" fog cards — their names,
 * descriptions and subtrees are not leaked before discovery. Clicking a
 * card opens its detail modal. This page never edits nodes: editing the
 * world map happens in the world customiser, and only before any
 * playthrough exists.
 */
export default function PlayMapPage() {
  const t = useTranslation();
  const { playthroughId } = useParams<{ playthroughId: string }>();
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [travelToId, setTravelToId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [locateRequest, setLocateRequest] = useState<MapLocateRequest | null>(null);

  useEffect(() => {
    if (!playthroughId) return;
    let cancelled = false;

    (async () => {
      const pt = await getPlaythrough(playthroughId);
      const worldIdValue: unknown = pt.worldId;
      const worldIdStr =
        typeof worldIdValue === 'string'
          ? worldIdValue
          : (worldIdValue as { _id?: string } | null)?._id;
      if (!worldIdStr) throw new Error('Missing world id');
      const tree = await getMapTree(worldIdStr, playthroughId);
      if (cancelled) return;
      setNodes(tree.nodes);
      setCurrentNodeId(typeof pt.currentNodeId === 'string' ? pt.currentNodeId : null);
      setTravelToId(pt.travelStatus?.toNodeId ?? null);
    })()
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load play map:', err);
          setLoadFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [playthroughId, reloadKey]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n._id, n])), [nodes]);
  const travelDestNode = travelToId ? nodeById.get(travelToId) : undefined;
  const selectedNode = selectedNodeId ? (nodeById.get(selectedNodeId) ?? null) : null;
  const displayNameOf = (n: MapNode) =>
    n.status === 'undiscovered' ? t.map.status.undiscovered : n.name;

  const discoveredCount = nodes.filter((n) => n.status !== 'undiscovered').length;

  const handleLocateNode = (id: string) => {
    setLocateRequest({ id, seq: Date.now() });
    setSelectedNodeId(null);
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-10.5rem)] min-h-[520px] w-full max-w-[1600px] flex-col gap-3 px-3 py-4 animate-fade-in sm:h-[calc(100dvh-8rem)] sm:px-4">
      <Link
        to={`/play/${playthroughId}`}
        className="inline-flex items-center gap-2 text-sm text-ink-2 hover:text-ink transition-colors min-h-[44px]"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {t.map.backToStory}
      </Link>

      <header className="mb-1 shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-display text-ink">{t.map.title}</h1>
            <p className="text-ink-2/60 mt-1 text-sm">{t.map.subtitle}</p>
            {!isLoading && !loadFailed && (
              <p className="text-xs text-ink-2/50 mt-2">
                {t.map.locationsCount.replace('{count}', String(discoveredCount))}
              </p>
            )}
          </div>
          {!isLoading && !loadFailed && (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              aria-label={t.map.retry}
              className="shrink-0 inline-flex items-center justify-center h-11 w-11 rounded-xl border border-line bg-surface-2 text-ink-2 hover:text-ink transition-colors min-h-[44px] focus-visible:ring-2 focus-visible:ring-accent"
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {travelDestNode && (
          <p role="status" className="mt-3 inline-flex items-center gap-2 rounded-full bg-warning/15 border border-warning/30 px-3 py-1.5 text-sm text-warning">
            <Compass size={14} aria-hidden="true" />
            {t.playthrough.travelingTo.replace('{name}', displayNameOf(travelDestNode))}
          </p>
        )}
      </header>

      {isLoading ? (
        <LoadingSkeleton variant="story" />
      ) : loadFailed ? (
        <div className="rounded-2xl border border-line bg-surface-2 p-6 text-center">
          <p className="text-sm text-ink-2">{t.map.error}</p>
          <button
            type="button"
            onClick={() => {
              setLoadFailed(false);
              setIsLoading(true);
              setReloadKey((k) => k + 1);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-foreground min-h-[44px] focus-visible:ring-2 focus-visible:ring-accent"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t.map.retry}
          </button>
        </div>
      ) : nodes.length === 0 ? (
        <p className="text-sm text-ink-2">{t.map.noDiscovered}</p>
      ) : (
        <section
          aria-label={t.map.title}
          className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-line bg-surface-2/40"
        >
          <MapTreeCanvas
            nodes={nodes}
            currentNodeId={currentNodeId}
            travelToId={travelToId}
            selectedNodeId={selectedNodeId}
            locateRequest={locateRequest}
            onSelectNode={setSelectedNodeId}
          />
        </section>
      )}

      <MapNodeDetailModal
        node={selectedNode}
        nodes={nodes}
        currentNodeId={currentNodeId}
        travelToId={travelToId}
        onClose={() => setSelectedNodeId(null)}
        onSelectNode={setSelectedNodeId}
        onLocateNode={handleLocateNode}
      />
    </div>
  );
}
