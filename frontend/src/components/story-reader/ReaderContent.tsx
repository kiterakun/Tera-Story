import { ThemeArtwork } from '../journal/ThemeArtwork';
import React, { useState } from 'react';
import { BookOpen, GitCompareArrows } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { StoryContent, type EntityRef } from '../StoryContent';
import { ChapterStatusOverlay } from '../ChapterStatusOverlay';
import { CombatPanel } from '../CombatPanel';
import { ChoiceCards } from '../ChoiceCards';
import { ChapterChangesModal } from './ChapterChangesModal';
import type { Chapter, Choice } from '../../types/story';
import type { CombatEncounter } from '../../services/playthroughApi';
import type { GenerationState, EventLogEntry } from '../../services/storyApi';

interface ReaderContentProps {
  isNewGame: boolean;
  chapters: Chapter[];
  activeChapter: Chapter | null;
  latestChapter: Chapter | null;
  isGenerating: boolean;
  isStreaming: boolean;
  streamingText: string;
  streamPhase: string;
  isOnLatest: boolean;
  isLatestFailed: boolean;
  isLatestToolsFailed: boolean;
  isToolsRunning: boolean;
  isRetryingTools: boolean;
  isAwaitingUser: boolean;
  generationState: GenerationState | null;
  recentEvents: EventLogEntry[];
  error: string | null;
  errorDetails?: { phase?: string; details?: string } | null;
  choices: Choice[];
  playthroughId: string;
  activeCombat: CombatEncounter | null;
  showChoices: boolean;
  onBeginStory: () => void;
  onEntityClick: (entity: EntityRef) => void;
  onRetry: () => void;
  onRetryTools: () => void;
  onResume: () => void;
  onViewLogs: () => void;
  onChangeSettings: () => void;
  onChoiceSelect: (choice: Choice | string) => void;
  onCombatUpdate: (combat: CombatEncounter) => void;
  onCombatEnd: () => void;
  bottomRef: React.RefObject<HTMLDivElement | null>;
}

export function ReaderContent({
  isNewGame,
  chapters,
  activeChapter,
  latestChapter,
  isGenerating,
  isStreaming,
  streamingText,
  streamPhase,
  isOnLatest,
  isLatestFailed,
  isLatestToolsFailed,
  isToolsRunning,
  isRetryingTools,
  isAwaitingUser,
  generationState,
  recentEvents,
  error,
  errorDetails,
  choices,
  playthroughId,
  activeCombat,
  showChoices,
  onBeginStory,
  onEntityClick,
  onRetry,
  onRetryTools,
  onResume,
  onViewLogs,
  onChangeSettings,
  onChoiceSelect,
  onCombatUpdate,
  onCombatEnd,
  bottomRef
}: ReaderContentProps) {
  const t = useTranslation();
  const [showChanges, setShowChanges] = useState(false);
  // "What changed" is available for any readable (non-failed, non-generating)
  // chapter — it diffs the chapter against the previous one.
  const canShowChanges = Boolean(
    activeChapter?.content && activeChapter.status !== 'failed' && !isGenerating,
  );

  // Overlay precedence — exactly ONE recovery path at a time:
  // awaiting-user (resume) > tools-failed (retry tools) > failed (retry).
  // The backend sets several flags at once (awaiting_user + failed chapter),
  // which previously stacked two competing retry buttons.
  const showAwaitingUser = isOnLatest && isAwaitingUser && !isGenerating;
  const showToolsFailed = isOnLatest && isLatestToolsFailed && !isGenerating && !showAwaitingUser;
  const showFailed = isOnLatest && isLatestFailed && !isGenerating && !showAwaitingUser && !showToolsFailed;

  return (
    <div className="flex-1 min-w-0">
      <article className="max-w-[46rem] mx-auto prose-read text-ink leading-[1.78] text-[1.2rem] sm:text-[1.32rem] py-5 px-5 md:px-8 md:py-8 [overflow-wrap:anywhere]">
        {(isNewGame || activeChapter?.chapterIndex === 0) && (
          <ThemeArtwork variant="strip" className="mb-5 h-32 sm:h-44 rounded-xl" />
        )}
        {/* Begin Story — fresh playthrough with no chapters */}
        {isNewGame && chapters.length === 0 && !isGenerating && (
          <div className="text-center py-16 animate-fade-in">
            <div className="mb-6">
              <BookOpen size={48} className="mx-auto text-accent/60" />
            </div>
            <h2 className="font-display text-2xl text-ink mb-3">{t.storyReader.beginAdventure}</h2>
            <p className="text-ink-2 text-base mb-8 max-w-md mx-auto">{t.storyReader.beginAdventureDesc}</p>
            <button
              onClick={onBeginStory}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent/90 text-accent-ink px-8 py-3.5 rounded-2xl font-display text-base transition-all duration-200 shadow-glow"
            >
              {t.storyReader.beginStory}
            </button>
          </div>
        )}

        {/* Current chapter content (with entity highlighting) */}
        {activeChapter && activeChapter.content && activeChapter.status !== 'failed' && (
          <div className="text-ink-2 animate-fade-in">
            <StoryContent
              text={activeChapter.content}
              onEntityClick={onEntityClick}
            />
          </div>
        )}

        {/* What changed this chapter — button at the end of the chapter */}
        {canShowChanges && activeChapter && (
          <div className="mt-8 flex justify-center animate-fade-in">
            <button
              type="button"
              onClick={() => setShowChanges(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface-2 px-5 py-2.5 text-sm font-medium text-ink hover:border-rar-legendary/50 hover:bg-surface transition-colors"
            >
              <GitCompareArrows className="h-4 w-4 text-rar-legendary" aria-hidden="true" />
              {t.storyReader.changesButton}
            </button>
          </div>
        )}
        {activeChapter && (
          <ChapterChangesModal
            open={showChanges}
            onClose={() => setShowChanges(false)}
            playthroughId={playthroughId}
            chapterId={activeChapter._id}
            title={`${t.storyReader.changesTitle} ${activeChapter.chapterIndex + 1}`}
          />
        )}

        {/* Chapter status overlays */}
        {isGenerating && (!latestChapter || !latestChapter.content) && (
          <ChapterStatusOverlay
            status="generating-first"
            isStreaming={isStreaming}
            streamingText={streamingText}
            streamPhase={streamPhase}
            onEntityClick={onEntityClick}
          />
        )}

        {isGenerating && isOnLatest && latestChapter?.content && !isToolsRunning && (
          <ChapterStatusOverlay
            status="generating-next"
            isStreaming={isStreaming}
            streamingText={streamingText}
            streamPhase={streamPhase}
            onEntityClick={onEntityClick}
          />
        )}

        {showFailed && (
          <ChapterStatusOverlay
            status="failed"
            error={error}
            errorDetails={errorDetails}
            busy={isGenerating || isRetryingTools}
            onRetry={onRetry}
            onChangeSettings={onChangeSettings}
          />
        )}

        {showAwaitingUser && (
          <ChapterStatusOverlay
            status="awaiting-user"
            error={error}
            errorDetails={errorDetails}
            generationState={generationState}
            recentEvents={recentEvents}
            busy={isGenerating || isRetryingTools}
            onResume={onResume}
            onViewLogs={onViewLogs}
            onChangeSettings={onChangeSettings}
          />
        )}

        {isOnLatest && activeChapter && activeChapter.content && isToolsRunning && !isRetryingTools && !showAwaitingUser && !showToolsFailed && (
          <ChapterStatusOverlay status="tools-running" />
        )}

        {showToolsFailed && (
          <ChapterStatusOverlay
            status="tools-failed"
            busy={isGenerating || isRetryingTools}
            onRetryTools={onRetryTools}
            onChangeSettings={onChangeSettings}
          />
        )}

        {isRetryingTools && (
          <ChapterStatusOverlay status="retrying-tools" />
        )}

        {error && !isLatestFailed && !isGenerating && (
          <ChapterStatusOverlay status="generic-error" error={error} errorDetails={errorDetails} />
        )}

        {/* Combat Panel — active encounter, or one that just ended this
            round (kept mounted by the parent until its delayed reload so the
            victory/defeat banner + final narrative actually display). */}
        {activeCombat && isOnLatest && !isGenerating && (
          <div className="mt-8 animate-fade-in">
            <CombatPanel
              combat={activeCombat}
              onCombatUpdate={onCombatUpdate}
              onCombatEnd={onCombatEnd}
            />
          </div>
        )}

        {/* Choice Cards — only on the latest chapter */}
        {showChoices && (
          <div className="mt-8 md:mt-10 animate-fade-in">
            <ChoiceCards
              choices={choices}
              isGenerating={isGenerating}
              playthroughId={playthroughId}
              onChoiceSelect={onChoiceSelect}
            />
          </div>
        )}

        {/* Reserve the choices area while generating so the column does not
            jump when the real ChoiceCards mount at completion. */}
        {!showChoices && isGenerating && choices.length > 0 && (
          <div aria-hidden="true" className="mt-16 min-h-[200px] md:mt-24" />
        )}

        <div ref={bottomRef} className="h-24 lg:h-16" />
      </article>
    </div>
  );
}
