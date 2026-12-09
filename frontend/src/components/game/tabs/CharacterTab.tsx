import type { Dispatch, SetStateAction } from 'react';
import type { EntityData } from '../../EntityDetailModal';
import type { Character } from '../../../services/playthroughApi';
import { useTranslation } from '../../../i18n';
import { getImageUrl } from '../../../utils/url';
import { EntityCard } from '../../../design-system/EntityCard';
import { MovementSummary } from '../../character/MovementSummary';

interface CharacterTabProps {
  protagonist: Character | null;
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  t: ReturnType<typeof useTranslation>;
}

export function CharacterTab({ protagonist, setDetailEntity, t }: CharacterTabProps) {
  if (!protagonist) {
    return (
      <div className="flex items-center justify-center h-48 text-ink-2/40">
        <p className="text-sm font-sans">{t.playthrough.noProtagonist}</p>
      </div>
    );
  }

  const statusLabel = t.entityStatus[protagonist.status as keyof typeof t.entityStatus] || protagonist.status;

  return (
    <div className="space-y-5 animate-fade-in">
      <EntityCard
        variant="character"
        name={protagonist.name}
        subtitle={t.characterCard.protagonist}
        description={protagonist.description}
        imageUrl={protagonist.imageUrl ? getImageUrl(protagonist.imageUrl) : undefined}
        imageAlt={protagonist.name}
        status={protagonist.status}
        statusLabel={statusLabel}
        onClick={() => setDetailEntity({ type: 'character', data: protagonist })}
      />
      <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink-2">
        <span className="font-medium text-ink">{t.movement.title}: </span>
        <MovementSummary movement={protagonist.movement} />
      </div>
      <p className="text-xs text-ink-2/50 text-center">
        {t.characterPanel.viewDetailsHint}
      </p>
    </div>
  );
}