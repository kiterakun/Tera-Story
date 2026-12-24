import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Compass, Save } from 'lucide-react';
import { useTranslation } from '../i18n';
import { Button, Card, Input } from '../design-system';
import { Spinner } from '../design-system/Spinner';
import { getWorld, updateWorld } from '../services/worldApi';
import { MultiverseMapEditor } from '../components/map/MultiverseMapEditor';
import type { World } from '../services/worldApi';
import { showError, showSuccess } from '../lib/toast';

const UNIT_PRESETS = ['km²', 'mi²', 'năm ánh sáng', 'AU'];

/**
 * MapCustomizePage — the multi-tier map customiser: world area + unit and the
 * recursive MapNode tree editor (add / edit / delete nodes + AI draft).
 */
export default function MapCustomizePage() {
  const t = useTranslation();
  const { worldId } = useParams<{ worldId: string }>();

  const [world, setWorld] = useState<World | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [totalArea, setTotalArea] = useState<number | undefined>(undefined);
  const [areaUnit, setAreaUnit] = useState<string>('km²');
  const [isSavingArea, setIsSavingArea] = useState(false);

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
    <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 py-8 sm:py-10">
      <header className="mb-8 border-b border-line pb-6">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent mb-1">
          {t.map.customizeEyebrow}
        </p>
        <div className="flex items-center gap-3">
          <Compass size={26} className="text-accent shrink-0" aria-hidden="true" />
          <h1 className="text-2xl sm:text-3xl font-display font-medium tracking-tight text-ink">
            {t.map.customizeTitle}
          </h1>
        </div>
        <p className="text-ink-2 mt-2 text-sm max-w-2xl leading-relaxed">{t.map.customizeDesc}</p>
      </header>

      <div className="space-y-6">
        {/* Area + unit — only meaningful for planet / super-continent scales */}
        {world.mapScale !== 'multiverse' && world.mapScale !== 'world' && (
        <Card variant="panel" className="p-6 rounded-[var(--radius-card,var(--radius-lg))] space-y-4">
          <h2 className="text-base font-display font-medium text-ink">{t.map.customizeAreaTitle}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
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
                className="w-full min-h-[44px] px-3 py-2 text-base rounded-[var(--radius,var(--radius-md))] bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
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
                    className={`min-h-[36px] px-3 py-1 rounded-[var(--radius,var(--radius-sm))] text-xs font-medium border transition-colors duration-fast ${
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
          </div>
          <Button variant="primary" onClick={handleSaveArea} loading={isSavingArea} leftIcon={<Save className="w-4 h-4" aria-hidden="true" />}>
            {t.map.saveArea}
          </Button>
        </Card>
        )}

        {/* Multi-tier tree editor + AI draft (world-level skeleton, stops above location) */}
        <MultiverseMapEditor worldId={worldId!} scale={world.mapScale} />
      </div>
    </div>
  );
}