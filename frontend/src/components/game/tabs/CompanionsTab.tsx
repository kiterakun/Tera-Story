import type { Dispatch, SetStateAction } from 'react';
import type { EntityData } from '../../EntityDetailModal';
import type { Character } from '../../../services/playthroughApi';
import { useTranslation } from '../../../i18n';
import { getImageUrl } from '../../../utils/url';
import { EntityCard } from '../../../design-system/EntityCard';

interface CompanionsTabProps {
  sortedNpcs: Character[];
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  t: ReturnType<typeof useTranslation>;
}

export function CompanionsTab({ sortedNpcs, setDetailEntity, t }: CompanionsTabProps) {
  if (sortedNpcs.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-ink-2/40">
        <p className="text-sm font-sans">{t.playthrough.noCompanions}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 animate-fade-in">
      {sortedNpcs.map(npc => {
        const statusLabel = t.entityStatus[npc.status as keyof typeof t.entityStatus] || npc.status;

        return (
          <EntityCard
            key={npc._id}
            variant="character"
            name={npc.name}
            subtitle={t.characterCard.npc}
            description={npc.description}
            imageUrl={npc.imageUrl ? getImageUrl(npc.imageUrl) : undefined}
            imageAlt={npc.name}
            status={npc.status}
            statusLabel={statusLabel}
            onClick={() => setDetailEntity({ type: 'character', data: npc })}
            aria-label={`${npc.name}, ${statusLabel}`}
            className="h-32 overflow-hidden"
          />
        );
      })}
    </div>
  );
}