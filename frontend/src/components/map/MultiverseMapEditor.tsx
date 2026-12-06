import { useCallback, useEffect, useState } from 'react';
import {
  getMapTree,
  createMapNode,
  updateMapNode,
  deleteMapNode,
  generateMapDraft,
  type MapNode,
  type MapDraft,
  type MapDraftNode,
  type MapTierType,
  type WorldMapScale,
} from '../../services/mapApi';
import { showSuccess, showError } from '../../lib/toast';

interface MultiverseMapEditorProps {
  worldId: string;
  scale: WorldMapScale;
}

const TIER_LABEL: Record<MapTierType, string> = {
  multiverse: 'Đa thế giới',
  world: 'Thế giới/Vũ trụ',
  planet: 'Hành tinh/Đại lục',
  region: 'Khu vực/Vùng',
  location: 'Địa điểm/Quốc gia',
};

const TIER_ORDER: MapTierType[] = ['multiverse', 'world', 'planet', 'region', 'location'];

/** The tier directly below `tier` (null when already at the bottom). */
function childTier(tier: MapTierType): MapTierType | null {
  const i = TIER_ORDER.indexOf(tier);
  return i >= 0 && i < TIER_ORDER.length - 1 ? TIER_ORDER[i + 1]! : null;
}

const AREA_UNIT_PRESETS = ['km²', 'ha', 'nghìn km²', 'triệu km²', 'tỷ km²', 'AU', 'năm ánh sáng'];

export function MultiverseMapEditor({ worldId, scale }: MultiverseMapEditorProps) {
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState<MapDraft | null>(null);
  const [applying, setApplying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tree = await getMapTree(worldId);
      setNodes(tree.nodes);
    } catch (err) {
      console.error('Failed to load map tree:', err);
      setError('Không tải được cây bản đồ.');
    } finally {
      setLoading(false);
    }
  }, [worldId]);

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
      showError('Cập nhật thất bại.');
    } finally {
      setBusyId(null);
    }
  };

  const removeNode = async (nodeId: string) => {
    setBusyId(nodeId);
    try {
      await deleteMapNode(nodeId);
      setNodes((prev) => prev.filter((n) => n._id !== nodeId && n.parentId !== nodeId));
      showSuccess('Đã xoá.');
    } catch (err) {
      console.error('Failed to delete node:', err);
      showError('Xoá thất bại.');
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
        name: 'Địa điểm mới',
      });
      await load();
      if (nodeIds[0]) setBusyId(nodeIds[0]);
    } catch (err) {
      console.error('Failed to create node:', err);
      showError('Tạo thất bại.');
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
      showError('Sinh draft thất bại.');
    } finally {
      setGenerating(false);
    }
  };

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
      showSuccess('Đã áp dụng draft.');
    } catch (err) {
      console.error('Failed to apply draft:', err);
      showError('Áp dụng thất bại.');
    } finally {
      setApplying(false);
    }
  };

  const topTier = TIER_ORDER.find((t) => t === scale) ?? 'world';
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
              {TIER_LABEL[node.tierType]}
            </span>
            <span className="text-[10px] text-ink-2">status: {node.status}</span>
          </div>
          <input
            className="w-full px-2 py-1 rounded-md bg-bg border border-line text-ink text-sm"
            value={node.name}
            disabled={busyId === node._id}
            onChange={(e) => setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, name: e.target.value } : n)))}
            onBlur={(e) => void patchNode(node._id, { name: e.target.value })}
          />
          <textarea
            className="w-full px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
            rows={2}
            placeholder="Mô tả"
            value={node.description}
            disabled={busyId === node._id}
            onChange={(e) => setNodes((prev) => prev.map((n) => (n._id === node._id ? { ...n, description: e.target.value } : n)))}
            onBlur={(e) => void patchNode(node._id, { description: e.target.value })}
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              className="w-28 px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
              value={node.area ?? ''}
              disabled={busyId === node._id}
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
              disabled={busyId === node._id}
              onChange={(e) => void patchNode(node._id, { areaUnit: e.target.value })}
            >
              {AREA_UNIT_PRESETS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 pt-1">
            {nextTier && (
              <button
                type="button"
                disabled={busyId === node._id}
                onClick={() => void addNode(node._id, nextTier)}
                className="px-2 py-1 rounded-md text-[10px] bg-surface-2 border border-line text-ink-2 hover:text-ink"
              >
                + con ({TIER_LABEL[nextTier]})
              </button>
            )}
            <button
              type="button"
              disabled={busyId === node._id}
              onClick={() => void removeNode(node._id)}
              className="px-2 py-1 rounded-md text-[10px] bg-surface-2 border border-line text-danger hover:opacity-80"
            >
              Xoá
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
        <h2 className="text-lg font-display text-ink">Bản đồ đa tầng · quy mô {scale}</h2>
        <button
          type="button"
          onClick={() => void load()}
          className="px-3 py-1.5 rounded-lg text-xs bg-surface-2 border border-line text-ink-2 hover:text-ink"
        >
          Tải lại
        </button>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {/* AI draft */}
      <div className="border border-line rounded-xl p-3 bg-surface space-y-2">
        <label className="text-sm font-medium text-ink">AI hỗ trợ sinh draft</label>
        <textarea
          className="w-full px-2 py-1 rounded-md bg-bg border border-line text-ink text-xs"
          rows={2}
          placeholder="Gợi ý cho AI (chủ đề, số lượng, bố cục…)"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerateDraft()}
          className="px-3 py-1.5 rounded-lg text-xs bg-accent text-accent-foreground disabled:opacity-50"
        >
          {generating ? 'Đang sinh…' : 'Sinh draft'}
        </button>
        {draft && (
          <div className="space-y-2 pt-2">
            <p className="text-xs text-ink-2">
              Draft: {draft.nodes.length} node gốc. Xem trước rồi áp dụng (thêm vào cây, không ghi đè).
            </p>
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
                {applying ? 'Đang áp dụng…' : 'Áp dụng vào cây'}
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-3 py-1.5 rounded-lg text-xs bg-surface-2 border border-line text-ink-2"
              >
                Bỏ
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tree */}
      {loading ? (
        <p className="text-sm text-ink-2">Đang tải…</p>
      ) : roots.length === 0 ? (
        <div className="border border-dashed border-line rounded-xl p-6 text-center space-y-2">
          <p className="text-sm text-ink-2">Chưa có node nào. Tạo node gốc ({TIER_LABEL[topTier]}) hoặc để AI sinh draft.</p>
          <button
            type="button"
            onClick={() => void addNode(null, topTier)}
            className="px-3 py-1.5 rounded-lg text-xs bg-accent text-accent-foreground"
          >
            + Tạo node gốc
          </button>
        </div>
      ) : (
        <div className="space-y-3">{roots.map((r) => renderNode(r, 0))}</div>
      )}
    </div>
  );
}