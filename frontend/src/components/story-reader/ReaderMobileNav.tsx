import type { Dispatch, SetStateAction } from 'react';
import { MobileDrawer } from '../MobileDrawer';
import ChapterNav from '../ChapterNav';
import RPGDrawer from '../RPGDrawer';
import type { Chapter } from '../../types/story';
import { useTranslation } from '../../i18n';
import { useStoryStore } from '../../stores/storyStore';
import type { EntityData } from '../EntityDetailModal';
import type { Relationship, Character, Item, SpecialItem } from '../../types';

type RpgTab = 'stats' | 'inventory' | 'abilities' | 'relations';

interface ReaderMobileNavProps {
  navOpen: boolean;
  setNavOpen: (open: boolean) => void;
  rpgOpen: boolean;
  setRpgOpen: (open: boolean) => void;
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
  // RPG Panel props
  rpgTab: RpgTab;
  setRpgTab: Dispatch<SetStateAction<RpgTab>>;
  tabLabels: Record<string, string>;
  protagonist: Character | null;
  sortedNpcs: Character[];
  sortedItems: Item[];
  sortedSpecialItems: SpecialItem[];
  characters: Character[];
  relationships: Relationship[];
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  setIsRelationshipModalOpen: Dispatch<SetStateAction<boolean>>;
  isRelationshipModalOpen: boolean;
}

export function ReaderMobileNav({
  navOpen,
  setNavOpen,
  rpgOpen,
  setRpgOpen,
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
  rpgTab,
  setRpgTab,
  tabLabels,
  protagonist,
  sortedNpcs,
  sortedItems,
  sortedSpecialItems,
  characters,
  relationships,
  setDetailEntity,
  setIsRelationshipModalOpen,
  isRelationshipModalOpen
}: ReaderMobileNavProps) {
  const t = useTranslation();
  const world = useStoryStore((state) => state.world);

  return (
    <>
      {/* Mobile RPG drawer (Phase 5 RPGDrawer, uses Drawer primitive) */}
      <RPGDrawer
        open={rpgOpen}
        onClose={() => setRpgOpen(false)}
        rpgTab={rpgTab}
        setRpgTab={setRpgTab}
        tabLabels={tabLabels}
        protagonist={protagonist}
        sortedNpcs={sortedNpcs}
        sortedItems={sortedItems}
        sortedSpecialItems={sortedSpecialItems}
        characters={characters}
        relationships={relationships}
        setDetailEntity={setDetailEntity}
        setIsRelationshipModalOpen={setIsRelationshipModalOpen}
        isRelationshipModalOpen={isRelationshipModalOpen}
        resourceTemplates={world?.resourceTemplates}
      />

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
          used to sit at the same fixed position until lg and covered it.
          The chapter / RPG drawers above are still reachable from that
          bar's "Read" and "Tools" entries. */}
    </>
  );
}
