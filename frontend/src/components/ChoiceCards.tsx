import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Star, ArrowRight, Sparkles, AlertTriangle, X, MapPin, Loader2 } from 'lucide-react';
import { Spinner } from '../design-system/Spinner';
import { cn, Input } from '../design-system';
import { useTranslation } from '../i18n';
import { showError } from '../lib/toast';
import { useDraftStore } from '../stores/draftStore';
import * as supportApi from '../services/supportApi';
import { getPlaythrough } from '../services/playthroughApi';
import { getMapTree } from '../services/mapApi';

/**
 * Matches the writer agent's `generateChoices` schema exactly
 * (backend/src/tools/generateChoices.ts): `text`, `type`, optional
 * `travelTo` (a location id).
 */
interface Choice {
  text: string;
  type: 'continue' | 'new_arc' | 'custom';
  travelTo?: string;
  travelMode?: 'foot' | 'mount' | 'flight' | 'swim' | 'teleport' | 'portal' | 'custom';
}

interface ChoiceCardsProps {
  choices: Choice[];
  isGenerating: boolean;
  playthroughId: string;
  onChoiceSelect: (choice: Choice | string) => void;
}

interface EnrichResult {
  enrichedChoice: string;
  warnings: string[];
  isValid: boolean;
  suggestions: string[];
}

export function ChoiceCards({ choices, isGenerating, playthroughId, onChoiceSelect }: ChoiceCardsProps) {
  const t = useTranslation();
  // Restore a previously submitted custom choice from the draft store — the
  // reader saves it on submit but nothing read it back, so a failed
  // generation (or a refresh) lost the player's typed text.
  const savedCustomChoice = useDraftStore((s) => {
    const entry = s.choices[playthroughId];
    return entry && 'choice' in entry.data ? entry.data.choice : '';
  });
  const [customChoice, setCustomChoice] = useState(savedCustomChoice);
  useEffect(() => {
    setCustomChoice((prev) => (prev === '' && savedCustomChoice ? savedCustomChoice : prev));
  }, [savedCustomChoice]);
  const [isEnriching, setIsEnriching] = useState(false);
  const [enrichResult, setEnrichResult] = useState<EnrichResult | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);
  /**
   * Destination names keyed by location id. `travelTo` is only an id in
   * the chapter payload, so the card resolves the display name lazily —
   * the alternative (showing the raw id) would leak a Mongo id to the user.
   */
  const [travelNames, setTravelNames] = useState<Record<string, string>>({});
  const [travelLoading, setTravelLoading] = useState(false);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const travelIds = choices
    .map((c) => c.travelTo)
    .filter((id): id is string => Boolean(id));

  const resolveTravelNames = async () => {
    if (travelIds.length === 0) return;
    setTravelLoading(true);
    try {
      const pt = await getPlaythrough(playthroughId);
      // GET /playthroughs/:id populates worldId to { _id, name } — extract
      // the id (using the object directly produced "/map/[object Object]/tree").
      const worldIdValue: unknown = pt.worldId;
      const worldIdStr =
        typeof worldIdValue === 'string'
          ? worldIdValue
          : (worldIdValue as { _id?: string } | null)?._id;
      if (!worldIdStr) return;
      const { nodes } = await getMapTree(worldIdStr, playthroughId);
      const byId: Record<string, string> = {};
      for (const n of nodes) {
        // Never name an undiscovered place the player has not found yet.
        if (n.status === 'undiscovered') continue;
        byId[n._id] = n.name;
      }
      setTravelNames((prev) => {
        const next = { ...prev };
        for (const id of travelIds) {
          if (byId[id]) next[id] = byId[id]!;
        }
        return next;
      });
    } catch {
      // Travel hints are decoration: if the map data can't load the card
      // still works, it just shows no destination label.
    } finally {
      setTravelLoading(false);
    }
  };

  // Resolve destination names as soon as travel choices appear — hover-only
  // resolution left touch/keyboard users without the destination label.
  const resolveRef = useRef(resolveTravelNames);
  resolveRef.current = resolveTravelNames;
  const travelKey = travelIds.join('|');
  useEffect(() => {
    if (!travelKey) return;
    void resolveRef.current();
  }, [travelKey]);

  const handleEnrichChoice = async () => {
    if (!customChoice.trim() || isEnriching) return;

    setIsEnriching(true);
    setEnrichResult(null);

    try {
      const result = await supportApi.enrichCustomChoice(playthroughId, customChoice.trim());
      setEnrichResult(result);
      if (result.enrichedChoice) {
        setCustomChoice(result.enrichedChoice);
      }
    } catch (err) {
      console.error('Enrich choice failed:', err);
      showError(t.toast.aiEnrichFailed);
    } finally {
      setIsEnriching(false);
    }
  };

  const handleSubmitChoice = () => {
    if (!customChoice.trim() || isGenerating) return;
    // Keep the text in the input until generation succeeds — clearing it here
    // lost the player's words when generation failed (the draft store is the
    // persistence layer; the parent clears it on success).
    onChoiceSelect(customChoice);
    setEnrichResult(null);
  };

  const handleSelectSuggestion = (suggestion: string) => {
    setCustomChoice(suggestion);
    setEnrichResult(null);
  };

  const dismissEnrichResult = () => {
    setEnrichResult(null);
  };

  /** Keyboard navigation within choice radiogroup. */
  const handleChoiceKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const count = choices.length;
    if (count === 0) return;
    let next = focusedIndex;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        e.preventDefault();
        next = (focusedIndex + 1) % count;
        break;
      case 'ArrowUp':
      case 'ArrowLeft':
        e.preventDefault();
        next = (focusedIndex - 1 + count) % count;
        break;
      case 'Home':
        e.preventDefault();
        next = 0;
        break;
      case 'End':
        e.preventDefault();
        next = count - 1;
        break;
      default:
        return;
    }
    setFocusedIndex(next);
    buttonRefs.current[next]?.focus();
  };

  return (
    <div
      className="mt-8 border-t border-line pt-6"
      role="radiogroup"
      aria-label={t.choiceCards.whatWillYouDo}
    >
      <h3 className="font-display text-2xl text-ink mb-4">
        {t.choiceCards.whatWillYouDo}
      </h3>

      {/* AI-generated choices */}
      <div className="grid gap-3 mb-4" onMouseEnter={resolveTravelNames}>
        {choices.map((choice, i) => {
          const isNewArc = choice.type === 'new_arc';
          const Icon = isNewArc ? Star : ArrowRight;
          const isFocused = focusedIndex === i;
          const travelName = choice.travelTo ? travelNames[choice.travelTo] : undefined;
          return (
            <button
              key={i}
              ref={(el) => { buttonRefs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={isFocused}
              aria-disabled={isGenerating}
              tabIndex={isFocused ? 0 : -1}
              onClick={() => !isGenerating && onChoiceSelect(choice)}
              onFocus={() => setFocusedIndex(i)}
              onKeyDown={handleChoiceKey}
              disabled={isGenerating}
              className={cn(
                'group relative w-full text-left rounded-xl border border-line bg-surface',
                'min-h-[88px] flex items-center px-4 py-3 sm:px-5',
                'transition-colors duration-fast ease-standard',
                !isGenerating && [
                  'hover:border-accent/50 hover:bg-surface-2',
                  'cursor-pointer',
                ],
                isFocused && [
                  'ring-2 ring-accent ring-offset-2 ring-offset-bg',
                  'border-accent/60',
                ],
                isGenerating && 'opacity-50 cursor-not-allowed',
              )}
            >
              <div className="flex items-start gap-3">
                <span className={cn(
                  'mt-0.5 shrink-0 transition-colors duration-fast',
                  isFocused ? 'text-accent' : 'text-ink-2',
                )}>
                  <Icon size={16} aria-hidden="true" />
                </span>
                <div className="flex-1 min-w-0">
                  <span className="font-read text-lg leading-relaxed block text-ink">
                    {choice.text}
                  </span>
                  {travelName && (
                    <span className="mt-1.5 inline-flex items-center gap-1 text-xs text-accent">
                      <MapPin size={12} aria-hidden="true" />
                      {t.choiceCards.travelTo.replace('{destination}', travelName)}
                    </span>
                  )}
                  {!travelName && choice.travelTo && travelLoading && (
                    <span className="mt-1.5 inline-flex items-center gap-1 text-xs text-ink-2">
                      <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                      {t.choiceCards.resolvingDestination}
                    </span>
                  )}
                </div>
                {/* New-arc marker is decorative — the text carries the meaning. */}
                {isNewArc && (
                  <span className="sr-only">{t.choiceCards.newArc}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom choice input */}
      <div className="space-y-3">
        <div className="flex items-end gap-2">
          <Input
            label={t.choiceCards.customLabel ?? t.choiceCards.customPlaceholder}
            wrapperClassName="flex-1 min-w-0"
            type="text"
            value={customChoice}
            onChange={e => { setCustomChoice(e.target.value); setEnrichResult(null); }}
            onKeyDown={e => e.key === 'Enter' && handleSubmitChoice()}
            placeholder={t.choiceCards.customPlaceholder}
            disabled={isGenerating || isEnriching}
            className="text-base h-11"
          />
          {/* AI Enrich button */}
          <button
            type="button"
            onClick={handleEnrichChoice}
            disabled={isGenerating || isEnriching || !customChoice.trim()}
            aria-label={t.choiceCards.enrichTooltip}
            className="w-11 h-11 shrink-0 grid place-items-center min-h-[44px] bg-surface-2 text-ink-2 border border-line hover:border-accent/40 hover:text-ink rounded-xl transition-colors duration-fast ease-standard disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {isEnriching ? <Spinner size="sm" /> : <Sparkles size={16} aria-hidden="true" />}
          </button>
          {/* Go button */}
          <button
            type="button"
            onClick={handleSubmitChoice}
            disabled={isGenerating || !customChoice.trim()}
            className="min-w-11 px-3 h-11 shrink-0 min-h-[44px] bg-accent hover:bg-accent/90 text-accent-ink rounded-xl transition-colors duration-fast ease-standard disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
          >
            {t.choiceCards.go}
          </button>
        </div>

        {/* Enrich Result Panel */}
        {enrichResult && (
          <div className="space-y-3">
            {/* Warnings */}
            {enrichResult.warnings.length > 0 && (
              <div
                className={cn(
                  'p-3 rounded-xl border text-sm',
                  enrichResult.isValid
                    ? 'bg-warning/10 border-warning/30 text-ink'
                    : 'bg-danger/10 border-danger/30 text-ink',
                )}
                role={enrichResult.isValid ? 'status' : 'alert'}
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
                  <div className="space-y-1">
                    {enrichResult.warnings.map((warning, i) => (
                      <p key={i}>{warning}</p>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={dismissEnrichResult}
                    aria-label={t.choiceCards.dismiss}
                    className="ml-auto shrink-0 opacity-60 hover:opacity-100 transition-opacity min-h-[44px] min-w-[44px] flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Suggestions */}
            {enrichResult.suggestions.length > 0 && (
              <div>
                <p className="text-xs text-ink-2 mb-2 font-medium uppercase tracking-wider">
                  {t.choiceCards.aiSuggestions}
                </p>
                <div className="space-y-1.5">
                  {enrichResult.suggestions.map((suggestion, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSelectSuggestion(suggestion)}
                      className="w-full text-left p-3 rounded-xl bg-surface-2 border border-line hover:border-accent/40 text-sm text-ink transition-colors duration-fast ease-standard min-h-[44px]"
                    >
                      <div className="flex items-start gap-2">
                        <Sparkles size={14} className="text-ink-2 mt-0.5 shrink-0" aria-hidden="true" />
                        <span className="font-read">{suggestion}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
