import { useCallback, useEffect, useState } from 'react';
import {
  getMapTree,
  createMapNode,
  updateMapNode,
  deleteMapNode,
  generateMapDraft,
  MAP_SCALE_TIERS,
  type MapNode,
  type MapDraft,
  type MapDraftNode,
  type MapTierType,
  type WorldMapScale,
  type MapDynamicStat,
} from '../../services/mapApi';
import { showSuccess, showError } from '../../lib/toast';
import { useTranslation } from '../../i18n';
import { MapTreeCanvas, type MapLocateRequest } from './MapTreeCanvas';
import { MapNodeDetailModal } from './MapNodeDetailModal';
import { MapNodeEditModal } from './MapNodeEditModal';

interface MultiverseMapEditorProps {
  worldId: string;
  scale: WorldMapScale;
}

/**
 * World map customiser: the multi-tier MapNode tree as an interactive
 * pan/zoom canvas. Clicking a node opens its edit modal (name/description/
 * area/dynamicStats, add-child, delete) while the world has no playthrough;
 * once any playthrough exists the server locks the map (409 on mutations)
 * and this editor switches to the read-only detail modal — undiscovered
 * nodes always show their real names here (author view, no fog masking).
 */
export function MultiverseMapEditor({ worldId, scale }: MultiverseMapEditorProps) {
  const t = useTranslation();
  const [nodes, setNodes] = useState<MapNode[]>([]);
  // Server-side lock: once the world has any playthrough its map can no
  // longer be edited (409 on every mutation) — mirror that as read-only UI.
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [locateRequest, setLocateRequest] = useState<MapLocateRequest | null>(null);

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState<MapDraft | null>(null);
  const [applying, setApplying] = useState(false);

  const tierLabel = (tier: string): string =>
    t.playthrough.tiers[tier as keyof typeof t.playthrough.tiers] ?? tier;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tree = await getMapTree(worldId);
      setNodes(tree.nodes);
      setLocked(tree.locked ?? false);
    } catch (err) {
      console.error('Failed to load map tree:', err);
      setError(t.map.multiverse.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [worldId, t.map.multiverse.loadFailed]);

  useEffect(() => {
    void load();
  }, [load]);

  const patchNode = async (nodeId: string, payload: Partial<MapNode>): Promise<boolean> => {
    try {
      const updated = await updateMapNode(nodeId, payload);
      setNodes((prev) => prev.map((n) => (n._id === nodeId ? updated : n)));
      return true;
    } catch (err) {
      console.error('Failed to update node:', err);
      showError(t.map.multiverse.updateFailed);
      return false;
    }
  };

  const removeNode = async (nodeId: string) => {
    try {
      await deleteMapNode(nodeId);
      setNodes((prev) => prev.filter((n) => n._id !== nodeId && n.parentId !== nodeId));
      setEditingId(null);
      showSuccess(t.map.multiverse.deleteSuccess);
    } catch (err) {
      console.error('Failed to delete node:', err);
      showError(t.map.multiverse.deleteFailed);
    }
  };

  const addNode = async (parentId: string | null, tierType: MapTierType): Promise<string | null> => {
    try {
      const { nodeIds } = await createMapNode(worldId, {
        parentId,
        tierType,
        name: t.map.multiverse.newName,
      });
      await load();
      return nodeIds[0] ?? null;
    } catch (err) {
      console.error('Failed to create node:', err);
      showError(t.map.multiverse.createFailed);
      return null;
    }
  };

  const handleGenerateDraft = async () => {
    if (locked) return;
    setGenerating(true);
    setError(null);
    try {
      const treeDraft = await generateMapDraft(worldId, 'support', prompt.trim() || undefined);
      setDraft(treeDraft);
    } catch (err) {
      console.error('Failed to generate draft:', err);
      showError(t.map.multiverse.draftFailed);
    } finally {
      setGenerating(false);
    }
  };

  const normalizeStatKey = (key: string): string => {
    const cleaned = key.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (!cleaned) return '';
    return cleaned.charAt(0).toLocaleUpperCase() + cleaned.slice(1);
  };

  const draftStats = (dyn?: Record<string, string | number>): MapDynamicStat[] | undefined =>
    dyn && Object.keys(dyn).length > 0
      ? Object.entries(dyn)
          .map(([k, v]) => ({ k: normalizeStatKey(k), v, t: typeof v === 'number' ? 'number' : 'text' }))
          .filter((s) => s.k !== '')
      : undefined;

  const applyDraftNodes = async (list: MapDraftNode[], parentId: string | null) => {
    for (const n of list) {
      const { nodeIds } = await createMapNode(worldId, {
        parentId,
        tierType: n.tierType,
        name: n.name,
        description: n.description,
        area: n.area,
        areaUnit: n.areaUnit,
        pos: n.pos,
        mandatory: n.mandatory,
        dynamicStats: draftStats(n.dynamicStats),
      });
      const id = nodeIds[0] ?? null;
      if (n.children && n.children.length > 0 && id) {
        await applyDraftNodes(n.children, id);
      }
    }
  };

  const handleApplyDraft = async () => {
    if (!draft || locked) return;
    setApplying(true);
    try {
      await applyDraftNodes(draft.nodes, null);
      setDraft(null);
      setPrompt('');
      await load();
      showSuccess(t.map.multiverse.applySuccess);
    } catch (err) {
      console.error('Failed to apply draft:', err);
      showError(t.map.multiverse.applyFailed);
    } finally {
      setApplying(false);
    }
  };

  const topTier = MAP_SCALE_TIERS[scale][0] ?? 'world';
  // World-level skeleton stops above `location` (locations are playthrough-scoped).
  const scaleTiers: MapTierType[] = MAP_SCALE_TIERS[scale].filter((tier) => tier !== 'location');
  /** The tier directly below `tier` within this scale (null at the bottom). */
  const childTier = (tier: MapTierType): MapTierType | null => {
    const i = scaleTiers.indexOf(tier);
    return i >= 0 && i < scaleTiers.length - 1 ? scaleTiers[i + 1]! : null;
  };

  const handleCanvasSelect = (id: string | null) => {
    if (!id) {
      setEditingId(null);
      setDetailId(null);
      return;
    }
    if (locked) setDetailId(id);
    else setEditingId(id);
  };

  const editingNode = editingId ? (nodes.find((n) => n._id === editingId) ?? null) : null;
  const detailNode = detailId ? (nodes.find((n) => n._id === detailId) ?? null) : null;
  const editingChildTier = editingNode ? childTier(editingNode.tierType) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-display font-medium text-ink">
          {t.map.multiverse.title.replace('{scale}', scale)}
        </h2>
        <span className="flex flex-wrap gap-2">
          {!locked && (
            <button
              type="button"
              onClick={() => void addNode(null, topTier)}
              className="min-h-[44px] px-4 py-2 rounded-[var(--radius,var(--radius-md))] text-sm font-medium bg-surface border border-line text-ink hover:border-accent hover:text-accent transition-colors"
            >
              {t.map.multiverse.createRoot}
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-[44px] px-4 py-2 rounded-[var(--radius,var(--radius-md))] text-sm font-medium bg-surface border border-line text-ink-2 hover:text-ink hover:border-ink-2 transition-colors"
          >
            {t.map.multiverse.reload}
          </button>
        </span>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {locked && (
        <p role="status" className="rounded-[var(--radius-card,var(--radius-md))] border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          {t.map.multiverse.lockedNotice}
        </p>
      )}

      {/* AI draft — creation is a mutation, hidden while locked */}
      {!locked && (
        <div className="border border-line rounded-[var(--radius-card,var(--radius-lg))] p-5 bg-surface space-y-3">
          <label htmlFor="map-ai-draft-prompt" className="block text-sm font-medium text-ink">
            {t.map.multiverse.aiDraftTitle}
          </label>
          <textarea
            id="map-ai-draft-prompt"
            className="w-full px-3.5 py-2.5 rounded-[var(--radius,var(--radius-md))] bg-bg border border-line text-ink text-base focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
            rows={2}
            placeholder={t.map.multiverse.aiDraftPlaceholder}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerateDraft()}
            className="min-h-[44px] px-5 py-2 rounded-[var(--radius,var(--radius-md))] text-sm font-semibold bg-accent text-accent-ink hover:bg-accent/90 disabled:opacity-50 transition-colors"
          >
            {generating ? t.map.multiverse.generating : t.map.multiverse.generate}
          </button>
          {draft && (
            <div className="space-y-3 pt-3 border-t border-line">
              <p className="text-xs text-ink-2">{t.map.multiverse.draftPreview.replace('{count}', String(draft.nodes.length))}</p>
              <pre className="text-xs text-ink-2 bg-bg border border-line rounded-lg p-3 overflow-auto max-h-48">
                {JSON.stringify(draft.nodes, null, 2)}
              </pre>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => void handleApplyDraft()}
                  className="min-h-[44px] px-5 py-2 rounded-[var(--radius,var(--radius-md))] text-sm font-semibold bg-accent text-accent-ink hover:bg-accent/90 disabled:opacity-50 transition-colors"
                >
                  {applying ? t.map.multiverse.applying : t.map.multiverse.apply}
                </button>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="min-h-[44px] px-4 py-2 rounded-[var(--radius,var(--radius-md))] text-sm font-medium bg-surface-2 border border-line text-ink-2 hover:text-ink transition-colors"
                >
                  {t.map.multiverse.discard}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tree canvas (author view: every node, real names incl. undiscovered) */}
      {loading ? (
        <p className="text-sm text-ink-2">{t.map.loading}</p>
      ) : nodes.length === 0 ? (
        <div className="border border-dashed border-line rounded-[var(--radius-card,var(--radius-lg))] p-8 text-center space-y-3">
          <p className="text-sm text-ink-2">{t.map.multiverse.empty}</p>
          {!locked && (
            <button
              type="button"
              onClick={() => void addNode(null, topTier)}
              className="min-h-[44px] px-5 py-2 rounded-[var(--radius,var(--radius-md))] text-sm font-semibold bg-accent text-accent-ink hover:bg-accent/90 transition-colors"
            >
              {t.map.multiverse.createRoot}
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label={t.map.multiverse.title.replace('{scale}', scale)}
          className="h-[calc(100dvh-18rem)] min-h-[480px] overflow-hidden rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface-2/40"
        >
          <MapTreeCanvas
            nodes={nodes}
            currentNodeId={null}
            travelToId={null}
            selectedNodeId={editingId ?? detailId}
            locateRequest={locateRequest}
            onSelectNode={handleCanvasSelect}
            maskUndiscovered={false}
            defaultExpandAll
          />
        </section>
      )}

      {editingNode && !locked && (
        <MapNodeEditModal
          key={editingNode._id}
          node={editingNode}
          canAddChild={editingChildTier !== null}
          childTierLabel={editingChildTier ? tierLabel(editingChildTier) : undefined}
          onClose={() => setEditingId(null)}
          onSave={(id, patch) => patchNode(id, patch)}
          onAddChild={async (node) => {
            const next = childTier(node.tierType);
            if (next) await addNode(node._id, next);
          }}
          onDelete={async (node) => {
            await removeNode(node._id);
          }}
        />
      )}

      {locked && detailNode && (
        <MapNodeDetailModal
          node={detailNode}
          nodes={nodes}
          currentNodeId={null}
          travelToId={null}
          unmasked
          onClose={() => setDetailId(null)}
          onSelectNode={setDetailId}
          onLocateNode={(id) => {
            setLocateRequest({ id, seq: Date.now() });
            setDetailId(null);
          }}
        />
      )}
    </div>
  );
}
