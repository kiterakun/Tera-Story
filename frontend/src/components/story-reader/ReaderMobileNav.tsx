import { MobileDrawer } from '../MobileDrawer';
import ChapterNav from '../ChapterNav';
import type { Chapter } from '../../types/story';
import { useTranslation } from '../../i18n';

interface ReaderMobileNavProps {
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
  chapters: Chapter[];
  goToChapter: (idx: number) => void;
  isOnLatest: boolean;
  currentChapterIdx: number;
  totalChapters: number;
  contextTokens: number | null;
  contextWindow?: number | null;
  handleSummarizeArc: () => void;
  isSummarizingArc: boolean;
  isGenerating: boolean;
  activeChapter: Chapter | undefined;
  isLatestFailed: boolean;
  isLatestToolsFailed: boolean;
  isNewGame: boolean;
  handleBeginStory: () => void;
}

/**
 * Mobile chapter-navigation drawer for the reader. (The former RPG drawer
 * was unreachable — nothing ever set it open; game state lives in the
 * GamePanel opened from the shell context bar.)
 */
export function ReaderMobileNav({
  navOpen,
  setNavOpen,
  chapters,
  goToChapter,
  isOnLatest,
  currentChapterIdx,
  totalChapters,
  contextTokens,
  contextWindow,
  handleSummarizeArc,
  isSummarizingArc,
  isGenerating,
  activeChapter,
  isLatestFailed,
  isLatestToolsFailed,
  isNewGame,
  handleBeginStory,
}: ReaderMobileNavProps) {
  const t = useTranslation();

  return (
    <>
      {/* Mobile chapter navigation drawer (slides from left) */}
      <MobileDrawer
        isOpen={navOpen}
        onClose={() => setNavOpen(false)}
        title={t.storyReader.storyNavigation}
        side="left"
      >
        <ChapterNav
          chapters={chapters}
          goToChapter={(idx) => { goToChapter(idx); setNavOpen(false); }}
          isOnLatest={isOnLatest}
          currentChapterIdx={currentChapterIdx}
          totalChapters={totalChapters}
          contextTokens={contextTokens}
          contextWindow={contextWindow}
          handleSummarizeArc={handleSummarizeArc}
          isSummarizingArc={isSummarizingArc}
          isGenerating={isGenerating}
          t={t}
          activeChapter={activeChapter}
          isLatestFailed={isLatestFailed}
          isLatestToolsFailed={isLatestToolsFailed}
          isNewGame={isNewGame}
          handleBeginStory={handleBeginStory}
        />
      </MobileDrawer>

      {/* No bottom bar here: `Layout` renders `MobileContextNav` (the
          shell-level playthrough context action bar from W1-S03), which
          already owns the bottom slot on <md. A second reader-owned bar
          used to sit at the same fixed position until lg and covered it. */}
    </>
  );
}
