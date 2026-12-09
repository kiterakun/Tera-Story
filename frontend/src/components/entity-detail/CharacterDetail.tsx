import { useLayoutEffect, useRef, useState } from 'react';
import { UserRound } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { Character } from '../../services/playthroughApi';
import { getImageUrl } from '../../utils/url';
import { DynamicStatList } from '../DynamicStatDisplay';
import { useStoryStore } from '../../stores/storyStore';
import { EntityCard } from '../../design-system/EntityCard';
import { HeroImage } from './HeroImage';
import { MovementSummary } from '../character/MovementSummary';

/**
 * A profile field (Background / Personality / Goals / Appearance) that shows a
 * short 3-line preview with a "Show more" toggle when the text overflows, and
 * collapses back with "Show less".
 */
function ExpandableField({ label, text }: { label: string; text: string }) {
  const t = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    if (expanded) return;
    const el = ref.current;
    if (!el) return;
    setOverflow(el.scrollHeight > el.clientHeight + 1);
  }, [text, expanded]);

  return (
    <div>
      <h4 className="text-xs text-ink-2/50 uppercase tracking-wider mb-1 font-medium">{label}</h4>
      <p
        ref={ref}
        className={`text-ink-2/80 text-sm leading-relaxed ${expanded ? '' : 'line-clamp-3'}`}
      >
        {text}
      </p>
      {overflow && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 text-xs font-medium text-accent hover:text-accent/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded px-1"
          aria-expanded={expanded}
        >
          {expanded ? t.characterPanel.showLess : t.characterPanel.showMore}
        </button>
      )}
    </div>
  );
}

export function CharacterDetail({ data }: { data: Character }) {
  const t = useTranslation();
  const { world } = useStoryStore();
  const statusLabel = t.entityStatus[data.status as keyof typeof t.entityStatus] || data.status;

  return (
    <div className="space-y-4">
      <HeroImage
        imageUrl={data.imageUrl}
        alt={data.name}
        entityType="character"
        entityId={data._id}
        fallbackIcon={<UserRound size={40} className="text-ink-2/40" />}
        borderClass="border-accent/30"
      />
      <EntityCard
        variant="character"
        name={data.name}
        subtitle={data.role === 'protagonist' ? t.characterPanel.protagonist : t.characterCard.npc}
        description={data.description}
        imageUrl={data.imageUrl ? getImageUrl(data.imageUrl) : undefined}
        imageAlt={data.name}
        status={data.status !== 'active' ? data.status : undefined}
        statusLabel={data.status !== 'active' ? statusLabel : undefined}
      />
      {(data.background || data.personality || data.goals || data.appearance) && (
        <div className="space-y-3">
          {data.background && (
            <ExpandableField label={t.characterPanel.background} text={data.background} />
          )}
          {data.personality && (
            <ExpandableField label={t.characterPanel.personality} text={data.personality} />
          )}
          {data.goals && (
            <ExpandableField label={t.characterPanel.goals} text={data.goals} />
          )}
          {data.appearance && (
            <ExpandableField label={t.characterPanel.appearance} text={data.appearance} />
          )}
        </div>
      )}
      {data.dynamicStats.length > 0 && (
        <div>
          <h4 className="text-xs text-ink-2/50 uppercase tracking-wider mb-3 font-medium">{t.storyReader.statsTab}</h4>
          <DynamicStatList stats={data.dynamicStats} templates={world?.resourceTemplates} />
        </div>
      )}
      <div className="space-y-1.5">
        <h4 className="text-xs text-ink-2/50 uppercase tracking-wider font-medium">{t.movement.title}</h4>
        <p className="text-sm text-ink-2">
          <MovementSummary movement={data.movement} />
        </p>
        <p className="text-xs text-ink-2/70 leading-relaxed">{t.movement.aiManagedNote}</p>
      </div>
    </div>
  );
}
