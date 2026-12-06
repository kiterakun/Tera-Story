import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Compass, Save, Sparkles, RefreshCw, Plus, Trash2, Globe, Mountain } from 'lucide-react';
import { useTranslation } from '../i18n';
import { Button, Card, Input, Textarea } from '../design-system';
import { Spinner } from '../design-system/Spinner';
import { getWorld, updateWorld } from '../services/worldApi';
import { MultiverseMapEditor } from '../components/map/MultiverseMapEditor';
import type { World } from '../services/worldApi';
import {
  getWorldMap,
  generateWorldMap,
  updateContinent,
  deleteContinent,
  createContinent,
  updateRegion,
  deleteRegion,
  createRegion,
  type Continent,
  type Region,
} from '../services/mapApi';
import { showSuccess, showError } from '../lib/toast';

const UNIT_PRESETS = ['km²', 'mi²', 'năm ánh sáng', 'AU'];

/**
 * MapCustomizePage — a full map editor: world area + unit, AI map prompt,
 * and inline editing of every continent and region (add / edit / delete).
 */
export default function MapCustomizePage() {
  const t = useTranslation();
  const { worldId } = useParams<{ worldId: string }>();

  const [world, setWorld] = useState<World | null>(null);
  const [continents, setContinents] = useState<Continent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalArea, setTotalArea] = useState<number | undefined>(undefined);
  const [areaUnit, setAreaUnit] = useState<string>('km²');
  const [mapPrompt, setMapPrompt] = useState('');
  const [isSavingArea, setIsSavingArea] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMap = () => {
    if (!worldId) return;
    getWorldMap(worldId)
      .then((data) => setContinents(structuredClone(data.continents ?? [])))
      .catch(() => showError(t.map.customizeLoadFailed));
  };

  useEffect(() => {
    if (!worldId) return;
    let active = true;
    setIsLoading(true);
    getWorld(worldId)
      .then(({ world: w }) => {
        if (!active) return;
        setWorld(w);
        setTotalArea(w.totalArea);
        setAreaUnit(w.areaUnit || 'km²');
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setIsLoading(false);
        showError(t.map.customizeLoadFailed);
      });
    loadMap();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId]);

  const handleSaveArea = async () => {
    if (!worldId) return;
    setIsSavingArea(true);
    try {
      const updated = await updateWorld(worldId, {
        totalArea: totalArea,
        areaUnit: areaUnit.trim() || 'km²',
      });
      setWorld(updated);
      showSuccess(t.map.areaSaved);
    } catch {
      showError(t.map.areaSaveFailed);
    } finally {
      setIsSavingArea(false);
    }
  };

  const handleRegenerate = async () => {
    if (!worldId) return;
    setIsGenerating(true);
    try {
      await generateWorldMap(worldId, 'support', mapPrompt.trim() || undefined);
      showSuccess(t.map.regenerateSuccess);
      loadMap();
    } catch {
      showError(t.map.regenerateFailed);
    } finally {
      setIsGenerating(false);
    }
  };

  const patchContinent = (id: string, patch: Partial<Continent>) =>
    setContinents((prev) => prev.map((c) => (c._id === id ? { ...c, ...patch } : c)));
  const patchRegion = (cid: string, rid: string, patch: Partial<Region>) =>
    setContinents((prev) =>
      prev.map((c) =>
        c._id === cid ? { ...c, regions: c.regions.map((r) => (r._id === rid ? { ...r, ...patch } : r)) } : c,
      ),
    );

  const saveContinent = async (c: Continent) => {
    setBusyId(c._id);
    try {
      const updated = await updateContinent(c._id, {
        name: c.name,
        description: c.description,
        terrainType: c.terrainType,
        climate: c.climate,
        dominantCulture: c.dominantCulture,
        area: c.area,
        areaUnit: c.areaUnit,
        center: c.center,
        neighborContinents: c.neighborContinents,
      });
      patchContinent(c._id, updated);
      showSuccess(t.map.itemSaved);
    } catch {
      showError(t.map.itemSaveFailed);
    } finally {
      setBusyId(null);
    }
  };

  const saveRegion = async (cid: string, r: Region) => {
    setBusyId(r._id);
    try {
      const updated = await updateRegion(r._id, {
        name: r.name,
        description: r.description,
        terrainType: r.terrainType,
        dangerLevel: r.dangerLevel,
        area: r.area,
        areaUnit: r.areaUnit,
        center: r.center,
        neighborRegions: r.neighborRegions,
        resources: r.resources,
      });
      patchRegion(cid, r._id, updated);
      showSuccess(t.map.itemSaved);
    } catch {
      showError(t.map.itemSaveFailed);
    } finally {
      setBusyId(null);
    }
  };

  const removeContinent = async (c: Continent) => {
    if (!window.confirm(t.map.confirmDelete.replace('{name}', c.name))) return;
    setBusyId(c._id);
    try {
      await deleteContinent(c._id);
      setContinents((prev) => prev.filter((x) => x._id !== c._id));
      showSuccess(t.map.itemDeleted);
    } catch {
      showError(t.map.itemDeleteFailed);
    } finally {
      setBusyId(null);
    }
  };

  const removeRegion = async (cid: string, r: Region) => {
    if (!window.confirm(t.map.confirmDelete.replace('{name}', r.name))) return;
    setBusyId(r._id);
    try {
      await deleteRegion(r._id);
      setContinents((prev) =>
        prev.map((c) => (c._id === cid ? { ...c, regions: c.regions.filter((x) => x._id !== r._id) } : c)),
      );
      showSuccess(t.map.itemDeleted);
    } catch {
      showError(t.map.itemDeleteFailed);
    } finally {
      setBusyId(null);
    }
  };

  const addContinent = async () => {
    if (!worldId) return;
    setBusyId('new-continent');
    try {
      const created = await createContinent(worldId, { name: t.map.newContinent });
      setContinents((prev) => [...prev, { ...created, regions: [] }]);
      showSuccess(t.map.itemSaved);
    } catch {
      showError(t.map.itemSaveFailed);
    } finally {
      setBusyId(null);
    }
  };

  const addRegion = async (cid: string) => {
    setBusyId(`new-region-${cid}`);
    try {
      const created = await createRegion(cid, { name: t.map.newRegion });
      setContinents((prev) =>
        prev.map((c) => (c._id === cid ? { ...c, regions: [...c.regions, { ...created, locations: [] }] } : c)),
      );
      showSuccess(t.map.itemSaved);
    } catch {
      showError(t.map.itemSaveFailed);
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center" role="status" aria-live="polite">
        <Spinner size="lg" className="w-10 h-10 text-accent" />
      </div>
    );
  }

  if (!world) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24 text-center">
        <Compass size={48} className="mx-auto text-ink-2 mb-4" aria-hidden="true" />
        <p className="text-sm text-ink-2 mb-6">{t.map.customizeLoadFailed}</p>
        <Button href="/worlds" variant="secondary" leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}>
          {t.map.backToWorldDetail}
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
      <nav className="mb-6">
        <Link
          to={`/worlds/${worldId}/map`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t.map.backToWorldDetail}
        </Link>
      </nav>

      {world.mapScale ? (
        <MultiverseMapEditor worldId={worldId!} scale={world.mapScale} />
      ) : null}

      <header className="mb-8">
        <p className="text-xs uppercase tracking-wider text-ink-2 mb-1">{t.map.customizeEyebrow}</p>
        <div className="flex items-center gap-3">
          <Compass size={28} className="text-accent shrink-0" aria-hidden="true" />
          <h1 className="text-2xl sm:text-3xl font-display text-ink font-bold">{t.map.customizeTitle}</h1>
        </div>
        <p className="text-ink-2 mt-2 text-sm max-w-2xl">{t.map.customizeDesc}</p>
      </header>

      <div className="space-y-6">
        {/* Area + unit */}
        <Card variant="panel" className="p-6 space-y-4">
          <h2 className="text-base font-display text-ink">{t.map.customizeAreaTitle}</h2>
          <Input
            label={t.worldCreate.totalArea}
            placeholder={t.worldCreate.totalAreaPlaceholder}
            type="number"
            min={0}
            value={totalArea ?? ''}
            onChange={(e) => {
              const raw = e.target.value;
              setTotalArea(raw.trim() === '' ? undefined : Number(raw));
            }}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="customize-area-unit" className="text-sm font-medium text-ink">
              {t.worldCreate.areaUnit}
            </label>
            <input
              id="customize-area-unit"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
              placeholder={t.worldCreate.areaUnitPlaceholder}
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              {UNIT_PRESETS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setAreaUnit(u)}
                  className={`px-2 py-1 rounded-md text-[10px] border transition-colors duration-fast ${
                    areaUnit === u
                      ? 'bg-accent-soft border-accent text-accent'
                      : 'bg-surface-2 border-line text-ink-2 hover:text-ink'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          <Button variant="primary" onClick={handleSaveArea} loading={isSavingArea} leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}>
            {t.map.saveArea}
          </Button>
        </Card>

        {/* AI map prompt + regenerate */}
        <Card variant="panel" className="p-6 space-y-4">
          <h2 className="text-base font-display text-ink flex items-center gap-2">
            <Sparkles size={16} className="text-accent" aria-hidden="true" />
            {t.map.customizeMapTitle}
          </h2>
          <Textarea
            label={t.map.mapPromptLabel}
            rows={3}
            value={mapPrompt}
            onChange={(e) => setMapPrompt(e.target.value)}
            placeholder={t.map.mapPromptPlaceholder}
          />
          <p className="text-xs text-ink-2">{t.map.mapPromptHint}</p>
          <Button variant="secondary" onClick={handleRegenerate} loading={isGenerating} leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}>
            {isGenerating ? t.map.regenerating : t.map.regenerate}
          </Button>
        </Card>

        {/* Continents + regions editor */}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-display text-ink flex items-center gap-2">
            <Globe size={18} className="text-accent" aria-hidden="true" />
            {t.map.customizeContinents}
          </h2>
          <Button variant="secondary" size="sm" onClick={addContinent} loading={busyId === 'new-continent'} leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}>
            {t.map.addContinent}
          </Button>
        </div>

        {continents.length === 0 && (
          <p className="text-sm text-ink-2 italic">{t.map.noContinents}</p>
        )}

        {!world.mapScale && continents.map((c) => (
          <Card key={c._id} variant="panel" className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Globe size={16} className="text-accent shrink-0" aria-hidden="true" />
              <h3 className="font-display text-ink text-base">{c.name}</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label={t.map.fieldName} value={c.name} onChange={(e) => patchContinent(c._id, { name: e.target.value })} />
              <Input
                label={t.map.areaLabel}
                type="number"
                min={0}
                value={c.area ?? ''}
                onChange={(e) => patchContinent(c._id, { area: e.target.value.trim() === '' ? undefined : Number(e.target.value) })}
              />
              <Input
                label={t.worldCreate.areaUnit}
                placeholder={t.worldCreate.areaUnitPlaceholder}
                value={c.areaUnit ?? ''}
                onChange={(e) => patchContinent(c._id, { areaUnit: e.target.value })}
              />
              <Input label={t.map.terrainLabel} value={c.terrainType ?? ''} onChange={(e) => patchContinent(c._id, { terrainType: e.target.value })} />
              <Input label={t.map.climateLabel} value={c.climate ?? ''} onChange={(e) => patchContinent(c._id, { climate: e.target.value })} />
              <Input label={t.map.cultureLabel} value={c.dominantCulture ?? ''} onChange={(e) => patchContinent(c._id, { dominantCulture: e.target.value })} />
            </div>
            <Textarea label={t.worldCreate.description} rows={2} value={c.description ?? ''} onChange={(e) => patchContinent(c._id, { description: e.target.value })} />
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={() => saveContinent(c)} loading={busyId === c._id} leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}>
                {t.map.save}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => removeContinent(c)} loading={busyId === c._id} leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}>
                {t.map.delete}
              </Button>
            </div>

            {/* Regions */}
            <div className="pt-3 border-t border-line space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-ink-2 flex items-center gap-1.5">
                  <Mountain size={14} aria-hidden="true" />
                  {t.map.regionListLabel}
                </h4>
                <Button variant="secondary" size="sm" onClick={() => addRegion(c._id)} loading={busyId === `new-region-${c._id}`} leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}>
                  {t.map.addRegion}
                </Button>
              </div>
              {c.regions.map((r) => (
                <div key={r._id} className="rounded-xl border border-line bg-surface-2/40 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input label={t.map.fieldName} value={r.name} onChange={(e) => patchRegion(c._id, r._id, { name: e.target.value })} />
                    <Input
                      label={t.map.dangerLabel.replace('{level}', '').trim() || 'Danger'}
                      type="number"
                      min={1}
                      value={r.dangerLevel}
                      onChange={(e) => patchRegion(c._id, r._id, { dangerLevel: Number(e.target.value) })}
                    />
                    <Input
                      label={t.map.areaLabel}
                      type="number"
                      min={0}
                      value={r.area ?? ''}
                      onChange={(e) => patchRegion(c._id, r._id, { area: e.target.value.trim() === '' ? undefined : Number(e.target.value) })}
                    />
                    <Input
                      label={t.worldCreate.areaUnit}
                      placeholder={t.worldCreate.areaUnitPlaceholder}
                      value={r.areaUnit ?? ''}
                      onChange={(e) => patchRegion(c._id, r._id, { areaUnit: e.target.value })}
                    />
                    <Input label={t.map.terrainLabel} value={r.terrainType ?? ''} onChange={(e) => patchRegion(c._id, r._id, { terrainType: e.target.value })} />
                  </div>
                  <Textarea label={t.worldCreate.description} rows={2} value={r.description ?? ''} onChange={(e) => patchRegion(c._id, r._id, { description: e.target.value })} />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" size="sm" onClick={() => saveRegion(c._id, r)} loading={busyId === r._id} leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}>
                      {t.map.save}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => removeRegion(c._id, r)} loading={busyId === r._id} leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}>
                      {t.map.delete}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}