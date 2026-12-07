import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Compass, RefreshCw } from 'lucide-react';
import { useTranslation } from '../i18n';
import { getPlaythrough } from '../services/playthroughApi';
import { getMapTree, type MapNode } from '../services/mapApi';
import { LoadingSkeleton } from '../components/LoadingSkeleton';

/**
 * Read-only in-playthrough map journal (/playthroughs/:playthroughId/map).
 * Shows world-level geography plus THIS playthrough's own nodes (backend
 * scope filter via ?playthroughId=). Undiscovered places render as
 * "Unknown" — their names/descriptions are not leaked before discovery.
 */
export default function PlayMapPage() {
  const t = useTranslation();
  const { playthroughId } = useParams<{ playthroughId: string }>();
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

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

  const { roots, childrenOf } = useMemo(() => {
    const childrenOf = new Map<string, MapNode[]>();
    for (const n of nodes) {
      const key = n.parentId ?? '__root__';
      const arr = childrenOf.get(key) ?? [];
      arr.push(n);
      childrenOf.set(key, arr);
    }
    return { roots: childrenOf.get('__root__') ?? [], childrenOf };
  }, [nodes]);

  const tierLabel = (tier: string) =>
    (t.playthrough.tiers as unknown as Record<string, string>)[tier] ?? tier;
  const statusLabel = (status: string) =>
    (t.map.status as unknown as Record<string, string>)[status] ?? status;

  const renderNode = (node: MapNode, depth: number, seen: Set<string>): React.ReactNode => {
    if (seen.has(node._id)) return null;
    seen.add(node._id);
    const isCurrent = node._id === currentNodeId;
    const undiscovered = node.status === 'undiscovered';
    const displayName = undiscovered ? t.map.status.undiscovered : node.name;

    return (
      <li key={node._id}>
        <div
          className="flex items-start gap-2 py-1.5"
          style={{ paddingLeft: `${depth * 20}px` }}
        >
          <Compass
            size={16}
            aria-hidden="true"
            className={isCurrent ? 'text-accent shrink-0 mt-0.5' : 'text-ink-2/40 shrink-0 mt-0.5'}
          />
          <div className="min-w-0">
            <p className="text-sm text-ink">
              <span className="font-medium">{displayName}</span>
              <span className="text-ink-2/60"> · {tierLabel(node.tierType)}</span>
              {isCurrent && (
                <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">
                  {t.map.currentBadge}
                </span>
              )}
              {!undiscovered && node.status && node.status !== 'known' && (
                <span className="ml-2 text-xs text-ink-2/60">{statusLabel(node.status)}</span>
              )}
            </p>
            {!undiscovered && node.description && (
              <p className="text-xs text-ink-2/70 mt-0.5">{node.description}</p>
            )}
            {!undiscovered && typeof node.area === 'number' && node.area > 0 && (
              <p className="text-xs text-ink-2/50 mt-0.5">
                {t.playthrough.areaLabel
                  .replace('{area}', String(Math.round(node.area)))
                  .replace('{unit}', node.areaUnit || 'km²')}
              </p>
            )}
          </div>
        </div>
        {(childrenOf.get(node._id) ?? []).length > 0 && (
          <ul>
            {(childrenOf.get(node._id) ?? []).map((child) => renderNode(child, depth + 1, seen))}
          </ul>
        )}
      </li>
    );
  };

  const discoveredCount = nodes.filter((n) => n.status !== 'undiscovered').length;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <Link
        to={`/play/${playthroughId}`}
        className="inline-flex items-center gap-2 text-sm text-ink-2 hover:text-ink transition-colors min-h-[44px]"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {t.map.backToStory}
      </Link>

      <header className="mt-4 mb-6">
        <h1 className="text-3xl font-display text-ink">{t.map.title}</h1>
        <p className="text-ink-2/60 mt-1 text-sm">{t.map.subtitle}</p>
        {!isLoading && !loadFailed && (
          <p className="text-xs text-ink-2/50 mt-2">
            {t.map.locationsCount.replace('{count}', String(discoveredCount))}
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
        <ul className="rounded-2xl border border-line bg-surface-2/60 px-4 py-3">
          {roots.map((n) => renderNode(n, 0, new Set<string>()))}
        </ul>
      )}
    </div>
  );
}
