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
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">{t.playthrough.noProtagonist}</p>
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
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-sm sm:p-5">
        <h4 className="mb-2 font-display text-base text-ink">{t.movement.title}</h4>
        <div className="text-sm font-sans leading-relaxed text-ink-2">
          <MovementSummary movement={protagonist.movement} />
        </div>
      </section>
      <p className="text-center text-xs font-sans text-ink-2">
        {t.characterPanel.viewDetailsHint}
      </p>
    </div>
  );
}
