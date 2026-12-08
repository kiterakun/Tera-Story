import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Modal } from '../../design-system/Modal';
import { useTranslation } from '../../i18n';
import type { MapNode } from '../../services/mapApi';
import type { DynamicStat } from '../../types/entities';

interface MapNodeEditModalProps {
  node: MapNode;
  canAddChild: boolean;
  childTierLabel?: string;
  onClose: () => void;
  onSave: (id: string, patch: Partial<MapNode>) => Promise<boolean>;
  onAddChild: (node: MapNode) => void | Promise<void>;
  onDelete: (node: MapNode) => void | Promise<void>;
}

const inputClass =
  'w-full rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';

function cloneStats(stats: DynamicStat[] | undefined): DynamicStat[] {
  return stats ? (JSON.parse(JSON.stringify(stats)) as DynamicStat[]) : [];
}

/**
 * Edit modal for one map node in the world customiser (unlocked worlds only).
 * Rendered keyed by node id so the local form always starts from that node's
 * current values. Save applies one PATCH with all changed fields.
 */
export function MapNodeEditModal({ node, canAddChild, childTierLabel, onClose, onSave, onAddChild, onDelete }: MapNodeEditModalProps) {
  const t = useTranslation();
  const [name, setName] = useState(node.name);
  const [description, setDescription] = useState(node.description ?? '');
  const [area, setArea] = useState(node.area !== undefined ? String(node.area) : '');
  const [areaUnit, setAreaUnit] = useState(node.areaUnit ?? 'km²');
  const [stats, setStats] = useState<DynamicStat[]>(() => cloneStats(node.dynamicStats));
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const unbounded = node.tierType === 'multiverse' || node.tierType === 'world';

  const updateStat = (index: number, patch: Partial<DynamicStat>) => {
    setStats((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanStats = stats
        .filter((s) => s.k.trim() !== '')
        .map((s) => {
          const raw = String(s.v);
          const val: string | number | boolean =
            s.t === 'number' && raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : s.v;
          return { k: s.k.trim(), v: val, t: s.t, ...(s.maxV !== undefined ? { maxV: s.maxV } : {}) };
        });
      const patch: Partial<MapNode> = {
        name: name.trim() || node.name,
        description,
        dynamicStats: cleanStats,
        ...(!unbounded
          ? { area: area.trim() === '' ? undefined : Number(area), areaUnit }
          : {}),
      };
      const ok = await onSave(node._id, patch);
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={t.map.tree.editNode} description={node.name} size="lg">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div className="space-y-1.5">
          <label htmlFor="map-node-name" className="text-sm font-medium text-ink">
            {t.map.fieldName}
          </label>
          <input id="map-node-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="map-node-description" className="text-sm font-medium text-ink">
            {t.map.multiverse.descriptionPlaceholder}
          </label>
          <textarea
            id="map-node-description"
            className={inputClass}
            rows={3}
            placeholder={t.map.multiverse.descriptionPlaceholder}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {!unbounded && (
          <div className="flex gap-2">
            <div className="space-y-1.5">
              <label htmlFor="map-node-area" className="text-sm font-medium text-ink">
                {t.map.tree.area}
              </label>
              <input
                id="map-node-area"
                type="number"
                min={0}
                className={`${inputClass} w-32`}
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="map-node-area-unit" className="text-sm font-medium text-ink">
                {t.map.areaLabel}
              </label>
              <input
                id="map-node-area-unit"
                className={`${inputClass} w-28`}
                value={areaUnit}
                onChange={(e) => setAreaUnit(e.target.value)}
              />
            </div>
          </div>
        )}

        {node.mandatory && Object.keys(node.mandatory).length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10px] uppercase tracking-wider text-ink-2">{t.map.multiverse.mandatory}</span>
            <div className="flex flex-wrap gap-1">
              {Object.entries(node.mandatory).map(([k, v]) => (
                <span key={k} className="rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-ink-2">
                  {k}: {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <span className="text-[10px] uppercase tracking-wider text-ink-2">{t.map.multiverse.dynamicStats}</span>
          <div className="space-y-1">
            {stats.map((s, si) => (
              <div key={si} className="flex items-center gap-1">
                <input
                  className={`${inputClass} w-24`}
                  value={s.k}
                  placeholder={t.map.multiverse.statKey}
                  aria-label={t.map.multiverse.statKey}
                  onChange={(e) => updateStat(si, { k: e.target.value })}
                />
                <input
                  className={`${inputClass} flex-1`}
                  value={String(s.v)}
                  placeholder={t.map.multiverse.statValue}
                  aria-label={t.map.multiverse.statValue}
                  onChange={(e) => updateStat(si, { v: e.target.value })}
                />
                <select
                  className="rounded-md border border-line bg-bg px-1 py-1 text-[10px] text-ink"
                  value={s.t}
                  aria-label={t.map.multiverse.statKey}
                  onChange={(e) => updateStat(si, { t: e.target.value })}
                >
                  <option value="text">text</option>
                  <option value="number">number</option>
                  <option value="progress">progress</option>
                  <option value="enum">enum</option>
                </select>
                <button
                  type="button"
                  aria-label={t.map.multiverse.removeStat}
                  onClick={() => setStats((prev) => prev.filter((_, xi) => xi !== si))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-danger hover:bg-surface-2"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setStats((prev) => [...prev, { k: '', v: '', t: 'text' }])}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-2 py-1 text-[10px] text-ink-2 hover:text-ink"
          >
            <Plus size={12} aria-hidden="true" />
            {t.map.multiverse.addStat}
          </button>
        </div>

        {confirmingDelete ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            <span className="flex-1">{t.map.tree.deleteConfirm}</span>
            <button
              type="button"
              onClick={() => void onDelete(node)}
              className="rounded-lg bg-danger px-3 py-1.5 text-xs font-medium text-danger-ink"
            >
              {t.map.multiverse.delete}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink-2"
            >
              {t.map.tree.cancel}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-danger/40 px-2.5 py-1.5 text-xs text-danger hover:bg-danger/10"
            >
              <Trash2 size={13} aria-hidden="true" />
              {t.map.multiverse.delete}
            </button>
            <span className="ml-auto flex gap-2">
              {canAddChild && (
                <button
                  type="button"
                  onClick={() => void onAddChild(node)}
                  className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink-2 hover:text-ink"
                >
                  {t.map.multiverse.addChild}
                  {childTierLabel ? ` (${childTierLabel})` : ''}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-line bg-surface-2 px-3 py-1.5 text-xs text-ink-2 hover:text-ink"
              >
                {t.map.tree.cancel}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground disabled:opacity-50"
              >
                {t.map.tree.saveChanges}
              </button>
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
