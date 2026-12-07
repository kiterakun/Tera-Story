import type { Dispatch, SetStateAction } from 'react';
import type { EntityData } from '../EntityDetailModal';
import type { Character, Item, SpecialItem, Relationship } from '../../services/playthroughApi';
import type { useTranslation } from '../../i18n';
import type { ArchivedEntities } from './tabs/ArchiveTab';
import type { GameTab } from './GameShell';
import { CharacterTab } from './tabs/CharacterTab';
import { CompanionsTab } from './tabs/CompanionsTab';
import { RelationshipsTab } from './tabs/RelationshipsTab';
import { InventoryTab } from './tabs/InventoryTab';
import { OrganizationsTab } from './tabs/OrganizationsTab';
import { ArchiveTab } from './tabs/ArchiveTab';
import { DirectorTabContent } from './DirectorTabContent';

interface GamePanelContentProps {
  activeTab: GameTab;
  worldId: string;
  playthroughId: string;
  protagonist: Character | null;
  sortedNpcs: Character[];
  sortedItems: Item[];
  sortedSpecialItems: SpecialItem[];
  characters: Character[];
  relationships: Relationship[];
  archived: ArchivedEntities | null;
  archiveLoading: boolean;
  archiveError: string | null;
  fetchArchived: () => Promise<void>;
  restoreEntity: (entityType: 'character' | 'item' | 'special-item' | 'location' | 'organization', entityId: string) => Promise<void>;
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  setIsRelationshipModalOpen: Dispatch<SetStateAction<boolean>>;
  t: ReturnType<typeof useTranslation>;
  memoryRefreshKey?: number;
}

export function GamePanelContent({
  activeTab,
  worldId,
  playthroughId,
  protagonist,
  sortedNpcs,
  sortedItems,
  sortedSpecialItems,
  characters,
  relationships,
  archived,
  archiveLoading,
  archiveError,
  fetchArchived,
  restoreEntity,
  setDetailEntity,
  setIsRelationshipModalOpen,
  t,
  memoryRefreshKey,
}: GamePanelContentProps) {
  switch (activeTab) {
    case 'character':
      return <CharacterTab protagonist={protagonist} setDetailEntity={setDetailEntity} t={t} />;
    case 'companions':
      return <CompanionsTab sortedNpcs={sortedNpcs} setDetailEntity={setDetailEntity} t={t} />;
    case 'relationships':
      return <RelationshipsTab relationships={relationships} characters={characters} setIsRelationshipModalOpen={setIsRelationshipModalOpen} t={t} />;
    case 'inventory':
      return <InventoryTab sortedItems={sortedItems} sortedSpecialItems={sortedSpecialItems} setDetailEntity={setDetailEntity} t={t} />;
    case 'organizations':
      return <OrganizationsTab worldId={worldId} playthroughId={playthroughId} setDetailEntity={setDetailEntity} t={t} />;
    case 'archive':
      return <ArchiveTab archived={archived} isLoading={archiveLoading} archiveError={archiveError} onRetry={fetchArchived} restoreEntity={restoreEntity} setDetailEntity={setDetailEntity} t={t} />;
    case 'director':
      return <DirectorTabContent playthroughId={playthroughId} memoryRefreshKey={memoryRefreshKey} />;
    default:
      return null;
  }
}
