import { Sparkles, AlertTriangle, RefreshCw } from 'lucide-react';
import { Spinner } from '../../design-system/Spinner';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system/cn';

const TONE_CHIPS = ['dark', 'hopeful', 'epic', 'gritty', 'mysterious'] as const;

interface AiWorldGeneratorProps {
  prompt: string;
  onChange: (value: string) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  tones?: ReadonlyArray<(typeof TONE_CHIPS)[number]>;
  selectedTones?: ReadonlyArray<(typeof TONE_CHIPS)[number]>;
  onToneToggle?: (tone: (typeof TONE_CHIPS)[number]) => void;
  previewName?: string;
  previewDescription?: string;
  previewGenre?: string;
}

export function AiWorldGenerator({
  prompt,
  onChange,
  onGenerate,
  isGenerating,
  errorMessage,
  onClearError,
  tones = TONE_CHIPS,
  selectedTones = [],
  onToneToggle,
  previewName,
  previewDescription,
  previewGenre,
}: AiWorldGeneratorProps) {
  const t = useTranslation();

  
  const handleInspire = () => {
    const prompts = t.worldCreate.inspirationPrompts;
    const pick = prompts[Math.floor(Math.random() * prompts.length)]!;
    onChange(pick);
  };

  return (
    <div className="bg-surface border border-line rounded-[var(--radius-card,var(--radius-lg))] p-6">
      <h2 className="text-lg font-display font-medium text-ink mb-1.5 flex items-center gap-2">
        <Sparkles size={18} className="text-accent shrink-0" aria-hidden="true" />
        {t.worldCreate.aiGenerateTitle}
      </h2>
      <p className="text-xs text-ink-2 mb-4 leading-relaxed">{t.worldCreate.aiGenerateHint}</p>

      <label htmlFor="ai-world-prompt" className="sr-only">
        {t.worldCreate.aiGenerateTitle}
      </label>
      <textarea
        id="ai-world-prompt"
        rows={3}
        className="w-full bg-bg border border-line rounded-[var(--radius,var(--radius-md))] px-3.5 py-3 text-base text-ink placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 outline-none transition-all resize-y mb-3"
        placeholder={t.worldCreate.aiPromptPlaceholder}
        value={prompt}
        onChange={(e) => onChange(e.target.value)}
        disabled={isGenerating}
      />

      {onToneToggle && (
        <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label={t.worldCreate.aiTones}>
          {tones.map((tone) => {
            const active = selectedTones.includes(tone);
            return (
              <button
                key={tone}
                type="button"
                onClick={() => onToneToggle(tone)}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-medium border transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'bg-accent-soft text-accent border-accent/40'
                    : 'bg-surface-2 text-ink-2 border-line hover:border-accent/60',
                )}
                aria-pressed={active}
              >
                {t.worldCreate.toneChipLabels[tone] ?? tone}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 mb-3">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating || !prompt.trim()}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-accent hover:bg-accent/90 text-accent-ink rounded-[var(--radius,var(--radius-md))] transition-all duration-fast font-semibold text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          {isGenerating ? (
            <>
              <Spinner size="sm" />
              {t.worldCreate.aiGenerating}
            </>
          ) : (
            <>
              <Sparkles size={16} aria-hidden="true" />
              {t.worldCreate.aiGenerateWorld}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleInspire}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-ink-2 hover:text-ink border border-line hover:border-ink-2 rounded-[var(--radius,var(--radius-md))] text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          {t.worldCreate.inspireMe}
        </button>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 p-3 rounded-xl border border-danger/30 bg-danger/10 text-danger"
        >
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="flex-1 text-sm">{errorMessage}</div>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="inline-flex items-center gap-1 text-danger/80 hover:text-danger text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-2 py-1"
              aria-label={t.common.retry}
              data-testid="ai-retry-button"
            >
              <RefreshCw size={12} aria-hidden="true" />
              {t.common.retry}
            </button>
          )}
        </div>
      )}

      {(previewName || previewDescription) && !isGenerating && (
        <div
          className="mt-3 p-3 rounded-xl border border-accent/30 bg-bg/60"
          data-testid="ai-world-preview"
          aria-live="polite"
        >
          <p className="text-[10px] uppercase tracking-wider text-ink-2/40 mb-1">
            {t.worldCreate.aiPreview}
          </p>
          {previewName && (
            <p className="text-sm font-display text-ink">{previewName}</p>
          )}
          {previewGenre && (
            <p className="text-xs text-accent capitalize">{previewGenre}</p>
          )}
          {previewDescription && (
            <p className="text-xs text-ink-2/60 mt-1 line-clamp-3">{previewDescription}</p>
          )}
        </div>
      )}
    </div>
  );
}
