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
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">{t.playthrough.noCompanions}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex items-center gap-2.5">
        <h3 className="font-display text-lg text-ink">{t.characterPanel.characters}</h3>
        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-sans font-medium text-accent tabular-nums">{sortedNpcs.length}</span>
      </div>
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
