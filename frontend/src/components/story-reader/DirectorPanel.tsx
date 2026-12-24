import { useEffect, useState } from 'react';
import { useTranslation } from '../../i18n';
import { Button, Card, CardBody } from '../../design-system';
import { showSuccess, showError } from '../../lib/toast';
import {
  DEFAULT_DIRECTOR,
  fetchDirector,
  putDirector,
  type DirectorSettings,
  type NarrativeStyle,
  type Pacing,
  type Tone,
} from './directorModel';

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
      <p className="text-xs font-sans font-semibold uppercase tracking-[0.18em] text-ink-2 mb-2.5">{label}</p>
      <div className="flex flex-wrap gap-1 rounded-[var(--radius-card)] border border-line bg-bg p-1.5">
        {options.map((opt) => {
          const active = opt === value;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`flex-1 min-h-11 min-w-[7rem] px-3.5 py-2 text-xs font-sans font-medium rounded-[var(--radius)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                active
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-2 hover:bg-surface-2 hover:text-ink'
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
    } catch (err) {
      console.error('Failed to save director settings:', err);
      showError(t.director.saveFailed);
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
  const narrativeStyleLabels: Record<NarrativeStyle, string> = {
    storytelling: t.director.narrativeStorytelling,
    deep: t.director.narrativeDeep,
    balanced: t.director.narrativeBalanced,
  };

  if (loading) {
    return <p className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm font-sans text-ink-2">{t.director.loading}</p>;
  }

  if (error) {
    return <p role="alert" className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm font-sans text-danger">{error}</p>;
  }

  return (
    <Card variant="panel" className="border border-line bg-surface shadow-sm">
      <CardBody className="p-5 sm:p-6">
        <header className="mb-6">
          <h3 className="font-display text-xl leading-snug text-ink">
            {t.director.title}
          </h3>
          <p className="text-sm font-sans text-ink-2 mt-2 leading-relaxed">
            {t.director.subtitle}
          </p>
          {/* BE: the writer agent reads these settings when it prepares the
              next chapter, so changes only land from the chapter after the
              current one. Say so — otherwise users think the change is
              broken when the running chapter does not move. */}
          <p className="mt-3 rounded-[var(--radius)] bg-accent-soft px-3.5 py-2.5 text-xs font-sans text-accent leading-relaxed">
            {t.director.effectiveNextChapter}
          </p>
        </header>

        <div className="space-y-6">
          <Segmented
            label={t.director.narrativeStyle}
            value={state.narrativeStyle}
            options={['storytelling', 'deep', 'balanced'] as const}
            onChange={(v) => set('narrativeStyle', v)}
            labels={narrativeStyleLabels}
          />
          <p className="text-xs font-sans text-ink-2 -mt-3 leading-relaxed">
            {t.director.narrativeStyleHint}
          </p>
          <Segmented
            label={t.director.tone}
            value={state.tone}
            options={['serious', 'balanced', 'whimsical'] as const}
            onChange={(v) => set('tone', v)}
            labels={toneLabels}
          />
          <Segmented
            label={t.director.pacing}
            value={state.pacing}
            options={['slow', 'normal', 'fast'] as const}
            onChange={(v) => set('pacing', v)}
            labels={pacingLabels}
          />
        </div>

        <div className="mt-7 flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-end">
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
