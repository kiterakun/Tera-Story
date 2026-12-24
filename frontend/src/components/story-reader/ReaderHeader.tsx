import { ChevronLeft, ChevronRight, BookOpen, ListTree, Scissors } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';
import { Spinner } from '../../design-system/Spinner';

interface ReaderHeaderProps {
  currentChapterIdx: number;
  totalChapters: number;
  isOnLatest: boolean;
  onGoToChapter: (idx: number) => void;
  onGoToLatest: () => void;
  /** Optional chapter title for the chapter being read. */
  chapterTitle?: string;
  /** Mobile only — opens the chapter navigation drawer. */
  onOpenNav?: () => void;
  /** Show the "summarize arc" recommendation banner. */
  showSummaryHint?: boolean;
  onSummarizeArc?: () => void;
  isSummarizingArc?: boolean;
  /** Disable arc summarization while a chapter is generating (backend also 429s). */
  isGenerating?: boolean;
}

export function ReaderHeader({
  currentChapterIdx,
  totalChapters,
  isOnLatest,
  onGoToChapter,
  onGoToLatest,
  chapterTitle,
  onOpenNav,
  showSummaryHint = false,
  onSummarizeArc,
  isSummarizingArc = false,
  isGenerating = false,
}: ReaderHeaderProps) {
  const t = useTranslation();

  // Compute current chapter number (1-indexed for display)
  const currentChapterNum = isOnLatest ? totalChapters : currentChapterIdx + 1;
  const progressPercent = totalChapters > 0
    ? Math.min(100, Math.max(0, (currentChapterNum / totalChapters) * 100))
    : 0;

  return (
    <header
      aria-label={t.storyReader.storyNavigation}
      className="py-2 sm:py-3"
    >
      <div className="flex items-center gap-2 sm:gap-3 min-h-[44px]">
        {/* Mobile only — open chapter navigation drawer (desktop uses the left rail) */}
        {onOpenNav && (
          <button
            type="button"
            onClick={onOpenNav}
            aria-label={t.storyReader.storyNavigation}
            title={t.storyReader.storyNavigation}
            className={cn(
              'lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center',
              'rounded-xl text-ink-2 hover:text-ink hover:bg-surface/60',
              'transition-colors duration-base ease-standard',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            )}
          >
            <ListTree size={20} aria-hidden="true" />
            <span className="text-xs ml-1 hidden min-[380px]:inline">{t.storyReader.storyNavigation}</span>
          </button>
        )}

        {/* Back / Previous chapter */}
        <button
          type="button"
          onClick={() => onGoToChapter((isOnLatest ? totalChapters - 1 : currentChapterIdx) - 1)}
          disabled={isOnLatest ? totalChapters <= 1 : currentChapterIdx <= 0}
          aria-label={t.storyReader.prevChapter}
          className={cn(
            'min-h-[44px] min-w-[44px] inline-flex items-center justify-center',
            'rounded-xl px-3 text-ink-2 hover:text-ink hover:bg-surface/60',
            'transition-colors duration-base ease-standard',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            'disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent',
          )}
          title={t.storyReader.prevChapter}
        >
          <ChevronLeft size={20} />
        </button>

        {/* Center: chapter title (mobile collapsed) + progress */}
        <div className="flex-1 min-w-0 flex flex-col items-center justify-center">
          {chapterTitle && (
            <h3
              className={cn(
                'font-display text-sm sm:text-base text-ink truncate max-w-full',
                'hidden sm:block', // hidden on mobile (<640px), shown ≥640px
              )}
              title={chapterTitle}
            >
              {chapterTitle}
            </h3>
          )}
          <div className="flex items-center gap-2 text-xs text-ink-2">
            <BookOpen size={12} className="shrink-0" aria-hidden="true" />
            <span className="font-sans uppercase tracking-wider whitespace-nowrap">
              {t.storyNav.chapter} {currentChapterNum}{totalChapters > 0 ? ` / ${totalChapters}` : ''}
            </span>
          </div>
        </div>

        {/* Next / Latest chapter */}
        <button
          type="button"
          onClick={() => {
            const next = (isOnLatest ? totalChapters - 1 : currentChapterIdx) + 1;
            if (next >= totalChapters - 1) onGoToLatest();
            else onGoToChapter(next);
          }}
          disabled={isOnLatest}
          aria-label={t.storyReader.nextChapter}
          className={cn(
            'min-h-[44px] min-w-[44px] inline-flex items-center justify-center',
            'rounded-xl px-3 text-ink-2 hover:text-ink hover:bg-surface/60',
            'transition-colors duration-base ease-standard',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            'disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent',
          )}
          title={t.storyReader.nextChapter}
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Progress bar (shown when >0 chapters) */}
      {totalChapters > 0 && (
        <div
          className="mt-1 h-0.5 bg-line rounded-full overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={totalChapters}
          aria-valuenow={currentChapterNum}
          aria-label={t.storyReader.chapterOf.replace('{current}', String(currentChapterNum)).replace('{total}', String(totalChapters))}
        >
          <div
            className="h-full bg-accent transition-[width] duration-slow ease-standard"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {/* Summarize-arc recommendation (large context or many chapters) */}
      {showSummaryHint && (
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning-soft px-3 py-2">
          <p className="text-xs text-ink-2 leading-snug">{t.storyReader.summaryHint}</p>
          <button
            type="button"
            onClick={onSummarizeArc}
            disabled={isSummarizingArc || isGenerating}
            className={cn(
              'shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg text-xs font-medium',
              'bg-warning text-accent-ink hover:opacity-90 transition-opacity duration-fast ease-standard',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-warning',
            )}
          >
            {isSummarizingArc ? (
              <>
                <Spinner size="sm" className="w-3 h-3" />
                {t.storyReader.summarizingArc}
              </>
            ) : (
              <>
                <Scissors size={12} aria-hidden="true" />
                {t.storyReader.summarizeArc}
              </>
            )}
          </button>
        </div>
      )}
    </header>
  );
}
