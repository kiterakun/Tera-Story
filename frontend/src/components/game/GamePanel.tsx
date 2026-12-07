import { useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { EntityData } from '../EntityDetailModal';
import type { Character, Item, SpecialItem, Relationship } from '../../services/playthroughApi';
import { useTranslation } from '../../i18n';
import { useArchive } from '../../hooks/useArchive';
import { GameShell, type GameTab } from './GameShell';
import { GamePanelContent } from './GamePanelContent';

interface GamePanelProps {
  isOpen: boolean;
  onClose: () => void;
  worldId: string;
  playthroughId: string;
  protagonist: Character | null;
  sortedNpcs: Character[];
  sortedItems: Item[];
  sortedSpecialItems: SpecialItem[];
  characters: Character[];
  relationships: Relationship[];
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  setIsRelationshipModalOpen: Dispatch<SetStateAction<boolean>>;
  t: ReturnType<typeof useTranslation>;
  /** Bumped after each generation reload so the Memory tab refetches while open. */
  memoryRefreshKey?: number;
}

export default function GamePanel({ isOpen, onClose, worldId, playthroughId, protagonist, sortedNpcs, sortedItems, sortedSpecialItems, characters, relationships, setDetailEntity, setIsRelationshipModalOpen, t, memoryRefreshKey }: GamePanelProps) {
  const [activeTab, setActiveTab] = useState<GameTab>('character');
  const { archived, isLoading: archiveLoading, error: archiveError, fetchArchived, restoreEntity } = useArchive(playthroughId);

  // Reset to character tab when playthrough changes
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setActiveTab('character');
  }, [playthroughId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (isOpen && activeTab === 'archive') fetchArchived();
  }, [isOpen, activeTab, fetchArchived, playthroughId]);

  if (!isOpen) return null;

  return (
    <GameShell activeTab={activeTab} onTabChange={setActiveTab} onClose={onClose} t={t}>
      <GamePanelContent
        activeTab={activeTab}
        worldId={worldId}
        playthroughId={playthroughId}
        protagonist={protagonist}
        sortedNpcs={sortedNpcs}
        sortedItems={sortedItems}
        sortedSpecialItems={sortedSpecialItems}
        characters={characters}
        relationships={relationships}
        archived={archived}
        archiveLoading={archiveLoading}
        archiveError={archiveError}
        fetchArchived={fetchArchived}
        restoreEntity={restoreEntity}
        setDetailEntity={setDetailEntity}
        setIsRelationshipModalOpen={setIsRelationshipModalOpen}
        t={t}
        memoryRefreshKey={memoryRefreshKey}
      />
    </GameShell>
  );
}
