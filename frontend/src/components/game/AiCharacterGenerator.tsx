import { useState } from 'react';
import { Sparkles, Wand2, AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Spinner } from '../../design-system/Spinner';
import { cn } from '../../design-system/cn';

const ROLE_CHIPS = ['protagonist', 'mentor', 'trickster', 'rival', 'guardian'] as const;
const TONE_CHIPS = ['stoic', 'cheerful', 'brooding', 'curious', 'flippant'] as const;

interface AiCharacterGeneratorProps {
  prompt: string;
  onChange: (value: string) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  previewName?: string;
  previewRole?: string;
  previewDescription?: string;
}

export function AiCharacterGenerator({
  prompt,
  onChange,
  onGenerate,
  isGenerating,
  errorMessage,
  onClearError,
  previewName,
  previewRole,
  previewDescription,
}: AiCharacterGeneratorProps) {
  const t = useTranslation();
  const retryLabel = t.common.retry;
  const [selectedRoles, setSelectedRoles] = useState<Array<(typeof ROLE_CHIPS)[number]>>([]);
  const [selectedTones, setSelectedTones] = useState<Array<(typeof TONE_CHIPS)[number]>>([]);

  const toggle = <T extends string>(value: T, list: T[], setter: (next: T[]) => void) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  return (
    <div className="bg-surface border border-line rounded-[var(--radius-card,var(--radius-lg))] p-6 transition-colors duration-fast">
      <div>
        <h2 className="text-lg font-display font-medium text-ink mb-1.5 flex items-center gap-2">
          <Sparkles size={18} className="text-accent shrink-0" aria-hidden="true" />
          {t.characterCreate.aiGenerateTitle}
        </h2>
        <p className="text-xs text-ink-2 leading-relaxed mb-4">
          {t.characterCreate.aiGenerateHint}
        </p>

        <label htmlFor="ai-character-prompt" className="sr-only">
          {t.characterCreate.aiGenerateTitle}
        </label>
        <textarea
          id="ai-character-prompt"
          rows={3}
          className="w-full bg-bg border border-line rounded-[var(--radius,var(--radius-md))] px-3.5 py-3 text-base text-ink placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/20 outline-none transition-colors resize-y font-read mb-3.5"
          placeholder={t.characterCreate.aiPromptPlaceholder}
          value={prompt}
          onChange={(e) => onChange(e.target.value)}
          disabled={isGenerating}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
          <fieldset>
            <legend className="text-xs uppercase tracking-wider text-ink-2 mb-1">{t.characterCreate.aiRoleChips}</legend>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.characterCreate.aiRoleGroupLabel}>
              {ROLE_CHIPS.map((role) => {
                const active = selectedRoles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => toggle(role, selectedRoles, setSelectedRoles)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      active
                        ? 'bg-accent-soft text-accent border-accent/40'
                        : 'bg-surface text-ink-2 border-line hover:border-accent/40',
                    )}
                    aria-pressed={active}
                  >
                    {t.characterCreate.roleChipLabels[role] ?? role}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-xs uppercase tracking-wider text-ink-2 mb-1">{t.characterCreate.aiToneChips}</legend>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.characterCreate.aiToneGroupLabel}>
              {TONE_CHIPS.map((tone) => {
                const active = selectedTones.includes(tone);
                return (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => toggle(tone, selectedTones, setSelectedTones)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      active
                        ? 'bg-accent-soft text-accent border-accent/40'
                        : 'bg-surface text-ink-2 border-line hover:border-accent/40',
                    )}
                    aria-pressed={active}
                  >
                    {t.characterCreate.toneChipLabels[tone] ?? tone}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !prompt.trim()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 bg-accent text-accent-ink hover:bg-accent/90 disabled:bg-surface-2 disabled:text-ink-2 disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--radius,var(--radius-md))] transition-colors duration-fast font-semibold text-sm active:translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            {isGenerating ? (
              <>
                <Spinner size="sm" className="text-current" />
                <span>{t.characterCreate.aiGenerating}</span>
              </>
            ) : (
              <>
                <Wand2 size={16} aria-hidden="true" />
                <span>{t.characterCreate.aiGenerateCharacter}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChange(t.characterCreate.inspirationPrompts[Math.floor(Math.random() * t.characterCreate.inspirationPrompts.length)]!)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-ink-2 hover:text-ink border border-line hover:border-ink-2 rounded-[var(--radius,var(--radius-md))] text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {t.characterCreate.inspireMe}
          </button>
        </div>

        {errorMessage && (
          <div
            id="ai-character-error"
            data-testid="ai-character-error"
            role="alert"
            className="mt-3 flex items-start gap-2 p-3 rounded-xl border border-danger/30 bg-danger/10 text-danger"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="flex-1 text-sm">{errorMessage}</div>
            {onClearError && (
              <button
                type="button"
                onClick={onClearError}
                className="inline-flex items-center gap-1 text-danger hover:text-danger/80 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-2 py-1"
                aria-label={retryLabel}
                data-testid="ai-retry-button"
              >
                <RefreshCw size={12} aria-hidden="true" />
                {retryLabel}
              </button>
            )}
          </div>
        )}

        {(previewName || previewDescription) && !isGenerating && (
          <div
            className="mt-3 p-3 rounded-xl border border-accent/30 bg-surface-2"
            data-testid="ai-character-preview"
            aria-live="polite"
          >
            <p className="text-xs uppercase tracking-wider text-ink-2 mb-1">
              {t.characterCreate.aiLivePreview}
            </p>
            {previewName && <p className="text-sm font-display text-ink">{previewName}</p>}
            {previewRole && <p className="text-xs text-accent capitalize">{previewRole}</p>}
            {previewDescription && <p className="text-xs text-ink-2 mt-1 line-clamp-3">{previewDescription}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
