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

interface MultiverseMapEditorProps {
  worldId: string;
  scale: WorldMapScale;
}

const AREA_UNIT_PRESETS = ['km²', 'ha', 'nghìn km²', 'triệu km²', 'tỷ km²', 'AU', 'năm ánh sáng'];

export function MultiverseMapEditor({ worldId, scale }: MultiverseMapEditorProps) {
  const t = useTranslation();
  const [nodes, setNodes] = useState<MapNode[]>([]);
  // Server-side lock: once the world has any playthrough its map can no
  // longer be edited (409 on every mutation) — mirror that as read-only UI.
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const patchNode = async (nodeId: string, payload: Partial<MapNode>) => {
    setBusyId(nodeId);
    try {
      const updated = await updateMapNode(nodeId, payload);
      setNodes((prev) => prev.map((n) => (n._id === nodeId ? updated : n)));
    } catch (err) {
      console.error('Failed to update node:', err);
      showError(t.map.multiverse.updateFailed);
    } finally {
      setBusyId(null);
    }
  };

  const removeNode = async (nodeId: string) => {
    setBusyId(nodeId);
    try {
      await deleteMapNode(nodeId);
      setNodes((prev) => prev.filter((n) => n._id !== nodeId && n.parentId !== nodeId));
      showSuccess(t.map.multiverse.deleteSuccess);
    } catch (err) {
      console.error('Failed to delete node:', err);
      showError(t.map.multiverse.deleteFailed);
    } finally {
      setBusyId(null);
    }
  };

  const addNode = async (parentId: string | null, tierType: MapTierType) => {
    setBusyId(parentId ?? 'root');
    try {
      const { nodeIds } = await createMapNode(worldId, {
        parentId,
        tierType,
        name: t.map.multiverse.newName,
      });
      await load();
      if (nodeIds[0]) setBusyId(nodeIds[0]);
    } catch (err) {
      console.error('Failed to create node:', err);
      showError(t.map.multiverse.createFailed);
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateDraft = async () => {
    setGenerating(true);
    setError(null);
    try {
      const result = await generateMapDraft(worldId, 'support', prompt.trim() || undefined);
      setDraft(result);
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
    if (!draft) return;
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
  const roots = nodes.filter((n) => !n.parentId);
  const childrenOf = (id: string) => nodes.filter((n) => n.parentId === id);

  const renderNode = (node: MapNode, depth: number) => {
    const kids = childrenOf(node._id);
    const nextTier = childTier(node.tierType);
    return (
      <div key={node._id} style={{ marginLeft: depth * 16 }}>
        <div className="border border-line rounded-xl p-3 bg-surface space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-soft text-accent border border-accent">
              {tierLabel(node.tierType)}
            </span>
            <span className="text-[10px] text-ink-2">{t.map.multiverse.status.replace('{status}', node.status)}</span>
          </div>
          <input
            className="w-full px-2 py-1 rounded-md bg-bg border border-line text-ink text-sm"
            value={node.name}
            disabled={busyId === node._id || locked}
            onChange={(e) => setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, name: e.target.value } : n)))}
            onBlur={(e) => void patchNode(node._id, { name: e.target.value })}
          />
          <textarea
            className="w-full px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
            rows={2}
            placeholder={t.map.multiverse.descriptionPlaceholder}
            value={node.description}
            disabled={busyId === node._id || locked}
            onChange={(e) => setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, description: e.target.value } : n)))}
            onBlur={(e) => void patchNode(node._id, { description: e.target.value })}
          />
          {/* Area — unbounded tiers (multiverse/world) carry no area at all */}
          {node.tierType !== 'multiverse' && node.tierType !== 'world' && (
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              className="w-28 px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
              value={node.area ?? ''}
              disabled={busyId === node._id || locked}
              onChange={(e) =>
                setNodes((prev) =>
                  prev.map((n) => (n._id === node._id ? { ...n, area: e.target.value === '' ? undefined : Number(e.target.value) } : n)),
                )
              }
              onBlur={(e) => void patchNode(node._id, { area: e.target.value === '' ? undefined : Number(e.target.value) })}
            />
            <select
              className="px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
              value={node.areaUnit ?? 'km²'}
              disabled={busyId === node._id || locked}
              onChange={(e) => void patchNode(node._id, { areaUnit: e.target.value })}
            >
              {AREA_UNIT_PRESETS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          )}

          {/* Locked mandatory metrics (system-defined per tier — read only) */}
          {node.mandatory && Object.keys(node.mandatory).length > 0 && (
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-ink-2">{t.map.multiverse.mandatory}</span>
              <div className="flex flex-wrap gap-1">
                {Object.entries(node.mandatory).map(([k, v]) => (
                  <span
                    key={k}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-surface-2 border border-line text-ink-2"
                  >
                    {k}: {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Custom dynamic stats (editable) */}
          <div className="space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-ink-2">{t.map.multiverse.dynamicStats}</span>
            {(node.dynamicStats ?? []).map((s, si) => (
              <div key={si} className="flex gap-1 items-center">
                <input
                  className="w-24 px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
                  value={s.k}
                  disabled={busyId === node._id || locked}
                  placeholder={t.map.multiverse.statKey}
                  onChange={(e) => {
                    const next = (node.dynamicStats ?? []).map((x, xi) => (xi === si ? { ...x, k: e.target.value } : x));
                    setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, dynamicStats: next } : n)));
                  }}
                  onBlur={() => void patchNode(node._id, { dynamicStats: node.dynamicStats })}
                />
                <input
                  className="flex-1 px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
                  value={String(s.v)}
                  disabled={busyId === node._id || locked}
                  placeholder={t.map.multiverse.statValue}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const val: string | number =
                      s.t === 'number' && raw.trim() !== '' && !isNaN(Number(raw)) ? Number(raw) : raw;
                    const next = (node.dynamicStats ?? []).map((x, xi) => (xi === si ? { ...x, v: val } : x));
                    setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, dynamicStats: next } : n)));
                  }}
                  onBlur={() => void patchNode(node._id, { dynamicStats: node.dynamicStats })}
                />
                <select
                  className="px-1 py-1 rounded-md bg-bg border border-line text-ink text-[10px]"
                  value={s.t}
                  disabled={busyId === node._id || locked}
                  onChange={(e) => {
                    const next = (node.dynamicStats ?? []).map((x, xi) => (xi === si ? { ...x, t: e.target.value } : x));
                    setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, dynamicStats: next } : n)));
                  }}
                  onBlur={() => void patchNode(node._id, { dynamicStats: node.dynamicStats })}
                >
                  <option value="text">text</option>
                  <option value="number">number</option>
                  <option value="progress">progress</option>
                  <option value="enum">enum</option>
                </select>
                <button
                  type="button"
                  disabled={busyId === node._id || locked}
                  onClick={() => {
                    const next = (node.dynamicStats ?? []).filter((_, xi) => xi !== si);
                    setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, dynamicStats: next } : n)));
                    void patchNode(node._id, { dynamicStats: next });
                  }}
                  className="px-2 py-1 rounded-md text-[10px] bg-surface-2 border border-line text-danger hover:opacity-80"
                >
                  {t.map.multiverse.removeStat}
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={busyId === node._id || locked}
              onClick={() => {
                const next: MapDynamicStat[] = [...(node.dynamicStats ?? []), { k: '', v: '', t: 'text' }];
                setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, dynamicStats: next } : n)));
                void patchNode(node._id, { dynamicStats: next });
              }}
              className="px-2 py-1 rounded-md text-[10px] bg-surface-2 border border-line text-ink-2 hover:text-ink"
            >
              {t.map.multiverse.addStat}
            </button>
          </div>

          <div className="flex gap-2 pt-1">
            {nextTier && (
              <button
                type="button"
                disabled={busyId === node._id || locked}
                onClick={() => void addNode(node._id, nextTier)}
                className="px-2 py-1 rounded-md text-[10px] bg-surface-2 border border-line text-ink-2 hover:text-ink"
              >
                {t.map.multiverse.addChild} ({tierLabel(nextTier)})
              </button>
            )}
            <button
              type="button"
              disabled={busyId === node._id || locked}
              onClick={() => void removeNode(node._id)}
              className="px-2 py-1 rounded-md text-[10px] bg-surface-2 border border-line text-danger hover:opacity-80"
            >
              {t.map.multiverse.delete}
            </button>
          </div>
        </div>
        {kids.map((k) => renderNode(k, depth + 1))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-display text-ink">{t.map.multiverse.title.replace('{scale}', scale)}</h2>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-lg text-xs bg-surface-2 border border-line text-ink-2 hover:text-ink"
        >
          {t.map.multiverse.reload}
        </button>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}
      {locked && (
        <p role="status" className="rounded-xl border border-warning/30 bg-warning/15 px-3 py-2 text-xs text-warning">
          {t.map.multiverse.lockedNotice}
        </p>
      )}

      {/* AI draft — creation is a mutation, hidden while locked */}
      {!locked && (
      <div className="border border-line rounded-xl p-3 bg-surface space-y-2">
        <label className="text-sm font-medium text-ink">{t.map.multiverse.aiDraftTitle}</label>
        <textarea
          className="w-full px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
          rows={2}
          placeholder={t.map.multiverse.aiDraftPlaceholder}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerateDraft()}
          className="px-3 py-1.5 rounded-lg text-xs bg-accent text-accent-foreground disabled:opacity-50"
        >
          {generating ? t.map.multiverse.generating : t.map.multiverse.generate}
        </button>
        {draft && (
          <div className="space-y-2 pt-2">
            <p className="text-xs text-ink-2">{t.map.multiverse.draftPreview.replace('{count}', String(draft.nodes.length))}</p>
            <pre className="text-[10px] text-ink-2 bg-bg border border-line rounded-md p-2 overflow-auto max-h-40">
              {JSON.stringify(draft.nodes, null, 2)}
            </pre>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={applying}
                onClick={() => void handleApplyDraft()}
                className="px-3 py-1.5 rounded-lg text-xs bg-accent text-accent-foreground disabled:opacity-50"
              >
                {applying ? t.map.multiverse.applying : t.map.multiverse.apply}
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-3 py-1.5 rounded-lg text-xs bg-surface-2 border border-line text-ink-2"
              >
                {t.map.multiverse.discard}
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Tree */}
      {loading ? (
        <p className="text-sm text-ink-2">{t.map.loading}</p>
      ) : roots.length === 0 ? (
        <div className="border border-dashed border-line rounded-xl p-6 text-center space-y-2">
          <p className="text-sm text-ink-2">{t.map.multiverse.empty}</p>
          {!locked && (
            <button
              type="button"
              onClick={() => void addNode(null, topTier)}
              className="px-3 py-1.5 rounded-lg text-xs bg-accent text-accent-foreground"
            >
              {t.map.multiverse.createRoot}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">{roots.map((r) => renderNode(r, 0))}</div>
      )}
    </div>
  );
}