import { useState } from 'react';
import { RefreshCw, AlertTriangle, ChevronDown, ChevronUp, Settings, ScrollText } from 'lucide-react';
import { useTranslation } from '../i18n';
import { StoryContent, type EntityRef } from './StoryContent';
import { Spinner } from '../design-system/Spinner';
import type { GenerationState, EventLogEntry } from '../services/storyApi';

interface ChapterStatusOverlayProps {
  status: 'generating-first' | 'generating-next' | 'failed' | 'tools-running' | 'tools-failed' | 'retrying-tools' | 'generic-error' | 'awaiting-user';
  isStreaming?: boolean;
  streamingText?: string;
  streamPhase?: string;
  error?: string | null;
  errorDetails?: { phase?: string; details?: string } | null;
  generationState?: GenerationState | null;
  recentEvents?: EventLogEntry[];
  onRetry?: () => void;
  onRetryTools?: () => void;
  onResume?: () => void;
  /** Disable recovery actions while another generation/retry is in flight. */
  busy?: boolean;
  onViewLogs?: () => void;
  onChangeSettings?: () => void;
  onEntityClick?: (ref: EntityRef) => void;
}

type PhaseLabelKey =
  | 'phaseContext'
  | 'phaseWriting'
  | 'phaseTools'
  | 'phasePostEffects'
  | 'phaseTravel'
  | 'phaseComplete';

function phaseLabelKey(phase?: string): PhaseLabelKey {
  switch (phase) {
    case 'context': return 'phaseContext';
    case 'writing': return 'phaseWriting';
    case 'tools': return 'phaseTools';
    // Stream-only phases emitted by the backend route (not persisted phases).
    case 'tools_complete': return 'phasePostEffects';
    case 'resuming': return 'phaseContext';
    case 'post_effects': return 'phasePostEffects';
    case 'travel': return 'phaseTravel';
    case 'complete': return 'phaseComplete';
    default: return 'phaseWriting';
  }
}

/** Map stream-only phase names onto the persisted pipeline order. */
function normalizeStreamPhase(phase?: string): string {
  if (phase === 'tools_complete') return 'post_effects';
  if (phase === 'resuming') return 'context';
  return phase ?? 'writing';
}

export function ChapterStatusOverlay({
  status,
  isStreaming,
  streamingText,
  streamPhase,
  error,
  errorDetails,
  generationState,
  recentEvents,
  onRetry,
  onRetryTools,
  onResume,
  busy = false,
  onViewLogs,
  onChangeSettings,
  onEntityClick,
}: ChapterStatusOverlayProps) {
  const t = useTranslation();
  const [showDetails, setShowDetails] = useState(false);

  // Generating states (first chapter or next chapter)
  if (status === 'generating-first' || status === 'generating-next') {
    // Screen-reader users get the phase change announced (W2-S05):
    // the spinner alone is invisible to them.
    const liveLabel = t.storyReader[phaseLabelKey(streamPhase)];

    // Ordered pipeline so the reader can see how far along generation is,
    // including after a refresh (phase falls back to the persisted phase).
    const phaseOrder = ['context', 'writing', 'tools', 'post_effects', 'travel'] as const;
    const activeIdx = Math.max(0, phaseOrder.indexOf(normalizeStreamPhase(streamPhase) as (typeof phaseOrder)[number]));

    return (
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`border border-line bg-surface rounded-[var(--radius-card)] p-5 sm:p-6 shadow-sm ${status === 'generating-first' ? 'mt-4' : 'mt-8'}`}
      >
        {isStreaming && streamingText ? (
          <div className="text-ink">
            <div className="flex items-center gap-2 mb-3">
              <Spinner size="sm" className="w-4 h-4 text-accent" />
              <span className="text-xs font-sans text-accent font-medium">
                {streamPhase === 'tools' ? t.storyReader.streamPhaseTools : t.storyReader.streamingChapter}
              </span>
            </div>
            <StoryContent text={streamingText} onEntityClick={onEntityClick} />
            <span className="inline-block w-0.5 h-4 bg-accent ml-0.5 align-middle" aria-hidden="true" />
          </div>
        ) : (
          <div className="flex items-center gap-3 text-ink-2">
            <Spinner size="lg" className="w-5 h-5 text-accent" />
            <div>
              <p className="font-display text-lg leading-snug text-ink">
                {liveLabel}
              </p>
              <p className="text-xs font-sans text-ink-2 mt-1 leading-relaxed">{t.storyReader.generatingHint}</p>
            </div>
          </div>
        )}

        {/* Phase pipeline — gives the wait a visible sense of progress. */}
        <ol className="mt-5 flex flex-wrap items-center gap-1.5" aria-hidden="true">
          {phaseOrder.map((phase, idx) => {
            const state = idx < activeIdx ? 'done' : idx === activeIdx ? 'active' : 'todo';
            return (
              <li key={phase} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${state === 'active' ? 'bg-accent-soft' : state === 'done' ? 'bg-surface-2' : 'bg-bg border border-line'}`}>
                <span
                  className={
                    state === 'active'
                      ? 'w-2 h-2 rounded-full bg-accent animate-pulse'
                      : state === 'done'
                        ? 'w-2 h-2 rounded-full bg-accent'
                        : 'w-2 h-2 rounded-full bg-line'
                  }
                />
                <span
                  className={
                    state === 'active'
                      ? 'text-xs font-sans font-medium text-accent'
                      : state === 'done'
                        ? 'text-xs font-sans text-ink-2'
                        : 'text-xs font-sans text-ink-2'
                  }
                >
                  {t.storyReader[phaseLabelKey(phase)]}
                </span>
              </li>
            );
          })}
        </ol>

        <p className="mt-3 text-xs font-sans text-ink-2 leading-relaxed">
          {t.storyReader.generatingBackgroundHint}
        </p>
      </div>
    );
  }

  // Awaiting user (auto-retries exhausted)
  if (status === 'awaiting-user') {
    const failedPhase = generationState?.error?.failedPhase ?? errorDetails?.phase;
    const attemptCount = failedPhase
      ? generationState?.phases.find((p) => p.phase === failedPhase)?.attempts ?? 0
      : 0;
    const maxAttempts = failedPhase
      ? generationState?.phases.find((p) => p.phase === failedPhase)?.maxAttempts ?? 0
      : 0;

    return (
      <div className="border border-line bg-surface rounded-[var(--radius-card)] p-5 sm:p-6 mt-4 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle size={20} className="text-danger shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-display text-lg text-danger">{t.storyReader.generationErrorTitle}</p>
            <p className="text-sm font-sans text-ink-2 mt-1 leading-relaxed">
              {t.storyReader.generationErrorHint}
            </p>

            {attemptCount > 0 && maxAttempts > 0 && (
              <p className="text-xs font-sans text-ink-2/40 mt-1">
                {t.storyReader.attemptNofM
                  .replace('{attempt}', String(attemptCount))
                  .replace('{max}', String(maxAttempts))}
                {failedPhase && ` · ${t.storyReader[phaseLabelKey(failedPhase)] ?? failedPhase}`}
              </p>
            )}

            {error && (
              <p className="text-xs font-mono text-danger mt-3 rounded-[var(--radius)] border border-line bg-bg p-3 break-words leading-relaxed">{error}</p>
            )}

            {showDetails && recentEvents && recentEvents.length > 0 && (
              <div className="mt-3 space-y-1 max-h-40 overflow-y-auto pr-2">
                {recentEvents.map((ev) => (
                  <div key={ev._id} className="text-xs font-sans flex items-start gap-2">
                    <span className={
                      ev.severity === 'error' ? 'text-danger' :
                      ev.severity === 'warning' ? 'text-warning' :
                      ev.severity === 'success' ? 'text-success' : 'text-ink-2/50'
                    }>●</span>
                    <span className="text-ink-2/60">{ev.title}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 mt-4">
              {onResume && (
                <button
                  onClick={onResume}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-danger-soft text-danger px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line hover:border-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw size={14} />
                  {t.storyReader.generationErrorResume}
                </button>
              )}
              {onChangeSettings && (
                <button
                  onClick={onChangeSettings}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-surface hover:bg-accent-soft text-ink-2 hover:text-accent px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Settings size={14} />
                  {t.storyReader.generationErrorChangeSettings}
                </button>
              )}
              {onViewLogs && (
                <button
                  onClick={onViewLogs}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-surface hover:bg-accent-soft text-ink-2 hover:text-accent px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ScrollText size={14} />
                  {t.storyReader.generationErrorLogs}
                </button>
              )}
              {recentEvents && recentEvents.length > 0 && (
                <button
                  onClick={() => setShowDetails((v) => !v)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius)] px-2 text-xs font-sans font-medium text-ink-2 hover:bg-accent-soft hover:text-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {showDetails ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  {showDetails ? t.storyReader.generationErrorHideDetails : t.storyReader.generationErrorShowDetails}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Failed chapter (legacy)
  if (status === 'failed') {
    return (
      <div className="border border-line bg-surface rounded-[var(--radius-card)] p-5 sm:p-6 mt-4 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle size={20} className="text-danger shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-display text-lg text-danger">{t.storyReader.generationFailed}</p>
            <p className="text-sm font-sans text-ink-2 mt-1 leading-relaxed">{error || t.storyReader.generationFailedHint}</p>
            {errorDetails?.phase && (
              <p className="text-xs font-sans text-ink-2/40 mt-1">
                {t.storyReader[phaseLabelKey(errorDetails.phase)]}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-4">
              {onRetry && (
                <button
                  onClick={onRetry}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-danger-soft text-danger px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line hover:border-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw size={14} />
                  {t.storyReader.retryGeneration}
                </button>
              )}
              {onChangeSettings && (
                <button
                  onClick={onChangeSettings}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-surface hover:bg-accent-soft text-ink-2 hover:text-accent px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Settings size={14} />
                  {t.storyReader.generationErrorChangeSettings}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Tools running
  if (status === 'tools-running') {
    return (
      <div className="border border-line bg-surface rounded-[var(--radius-card)] px-5 py-4 mt-4 shadow-sm">
        <div className="flex items-center gap-3 text-ink-2/60">
          <Spinner size="sm" className="w-4 h-4 text-info" />
          <p className="text-sm font-sans font-medium text-info">{t.storyReader.updatingGameState}</p>
        </div>
      </div>
    );
  }

  // Tools failed
  if (status === 'tools-failed') {
    return (
      <div className="border border-line bg-surface rounded-[var(--radius-card)] p-5 sm:p-6 mt-4 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="text-warning shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-display text-lg text-warning">{t.storyReader.toolsFailedTitle}</p>
            <p className="text-sm font-sans text-ink-2 mt-1 leading-relaxed">{t.storyReader.toolsFailedHint}</p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {onRetryTools && (
                <button
                  onClick={onRetryTools}
                  disabled={busy}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-warning-soft text-warning px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw size={14} />
                  {t.storyReader.retryTools}
                </button>
              )}
              {onChangeSettings && (
                <button
                  onClick={onChangeSettings}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-surface hover:bg-accent-soft text-ink-2 hover:text-accent px-4 py-2 rounded-[var(--radius)] text-sm font-sans font-medium transition-colors border border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Settings size={14} />
                  {t.storyReader.generationErrorChangeSettings}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Retrying tools
  if (status === 'retrying-tools') {
    return (
      <div className="border border-line bg-surface rounded-[var(--radius-card)] px-5 py-4 mt-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Spinner size="sm" className="w-4 h-4 text-info" />
          <p className="text-sm font-sans font-medium text-info">{t.storyReader.retryingTools}</p>
        </div>
      </div>
    );
  }

  // Generic error
  if (status === 'generic-error') {
    return (
      <div className="border border-line bg-surface rounded-[var(--radius-card)] px-5 py-4 mt-4 shadow-sm">
        <div className="flex items-center gap-2 text-warning">
          <AlertTriangle size={16} />
          <p className="text-sm font-sans">{error}</p>
        </div>
      </div>
    );
  }

  return null;
}
