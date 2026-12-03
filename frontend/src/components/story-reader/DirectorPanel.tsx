import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n';
import { Button, Card, CardBody } from '../../design-system';
import { showSuccess, showError } from '../../lib/toast';
import {
  DEFAULT_DIRECTOR,
  fetchDirector,
  putDirector,
  type DirectorSettings,
  type Pacing,
  type Tone,
} from './directorModel';

interface SliderProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}
function Slider({ label, value, onChange, min = 0, max = 100 }: SliderProps) {
  return (
    <label className="block">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2/70">
          {label}
        </span>
        <span className="text-xs font-mono text-rar-legendary">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-rar-legendary"
        aria-label={label}
      />
    </label>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  labels: Record<T, string>;
}
function Segmented<T extends string>({ label, value, options, onChange, labels }: SegmentedProps<T>) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ink-2/70 mb-2">{label}</p>
      <div className="inline-flex rounded-xl border border-line/70 bg-surface-2/40 p-1">
        {options.map((opt) => {
          const active = opt === value;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                active
                  ? 'bg-rar-legendary/20 text-rar-legendary shadow-gold'
                  : 'text-ink-2/70 hover:text-ink'
              }`}
              aria-pressed={active}
            >
              {labels[opt]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DirectorPanelProps {
  playthroughId: string;
}

export function DirectorPanel({ playthroughId }: DirectorPanelProps) {
  const t = useTranslation();

  const [state, setState] = useState<DirectorSettings>(DEFAULT_DIRECTOR);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchDirector(playthroughId)
      .then((d) => {
        if (!cancelled) setState(d);
      })
      .catch(() => {
        if (!cancelled) setError(t.director.loadFailed);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [playthroughId, t.director.loadFailed]);

  const set = <K extends keyof DirectorSettings>(key: K, value: DirectorSettings[K]) => {
    setState((s) => ({ ...s, [key]: value }));
  };

  const onReset = () => setState(DEFAULT_DIRECTOR);

  const onSave = async () => {
    setSaving(true);
    try {
      const updated = await putDirector(playthroughId, state);
      if (updated) {
        setState(updated);
        showSuccess(t.director.saved);
      } else {
        showError(t.director.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  };

  const toneLabels: Record<Tone, string> = {
    serious: t.director.toneSerious,
    balanced: t.director.toneBalanced,
    whimsical: t.director.toneWhimsical,
  };
  const pacingLabels: Record<Pacing, string> = {
    slow: t.director.pacingSlow,
    normal: t.director.pacingNormal,
    fast: t.director.pacingFast,
  };

  if (loading) {
    return <p className="text-sm text-ink-2">{t.director.loading}</p>;
  }

  if (error) {
    return <p className="text-sm text-danger">{error}</p>;
  }

  return (
    <Card variant="panel" className="border-accent/20 bg-surface-2">
      <CardBody>
        <header className="mb-4">
          <h3 className="font-display text-lg text-ink">
            {t.director.title}
          </h3>
          <p className="text-xs text-ink-2 mt-1">
            {t.director.subtitle}
          </p>
          {/* BE: the writer agent reads these settings when it prepares the
              next chapter, so changes only land from the chapter after the
              current one. Say so — otherwise users think the change is
              broken when the running chapter does not move. */}
          <p className="text-xs text-accent mt-1">
            {t.director.effectiveNextChapter}
          </p>
        </header>

        <div className="space-y-5">
          <Segmented
            label={t.director.tone}
            value={state.tone}
            options={['serious', 'balanced', 'whimsical'] as const}
            onChange={(v) => set('tone', v)}
            labels={toneLabels}
          />
          <Slider
            label={t.director.danger}
            value={state.danger}
            onChange={(v) => set('danger', v)}
          />
          <Slider
            label={t.director.romance}
            value={state.romance}
            onChange={(v) => set('romance', v)}
          />
          <Slider
            label={t.director.comedy}
            value={state.comedy}
            onChange={(v) => set('comedy', v)}
          />
          <Segmented
            label={t.director.pacing}
            value={state.pacing}
            options={['slow', 'normal', 'fast'] as const}
            onChange={(v) => set('pacing', v)}
            labels={pacingLabels}
          />
        </div>

        <div className="mt-6 flex gap-2">
          <Button variant="ghost" size="sm" onClick={onReset} disabled={saving}>
            {t.director.reset}
          </Button>
          <Button variant="gold" size="sm" onClick={onSave} disabled={saving}>
            {saving ? t.director.saving : t.director.save}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
