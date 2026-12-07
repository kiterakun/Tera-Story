import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { UserRound } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { Character, CharacterMovement } from '../../services/playthroughApi';
import { getImageUrl } from '../../utils/url';
import { DynamicStatList } from '../DynamicStatDisplay';
import { useStoryStore } from '../../stores/storyStore';
import { EntityCard } from '../../design-system/EntityCard';
import { Button } from '../../design-system/Button';
import { showSuccess, showError } from '../../lib/toast';
import { HeroImage } from './HeroImage';
import { MovementEditor, MovementSummary } from '../character/MovementEditor';
import { normalizeMovement } from '../character/movement';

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
  const updateCharacterMovement = useStoryStore((s) => s.updateCharacterMovement);
  const statusLabel = t.entityStatus[data.status as keyof typeof t.entityStatus] || data.status;

  // The modal receives a snapshot of the character at click time, so a local
  // override carries the just-saved movement until the modal is reopened.
  const [savedMovement, setSavedMovement] = useState<CharacterMovement | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftMovement, setDraftMovement] = useState<CharacterMovement>(() =>
    normalizeMovement(data.movement),
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setSavedMovement(null);
    setEditing(false);
    setDraftMovement(normalizeMovement(data.movement));
    // Only reset when a different character is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data._id]);

  const effectiveMovement = savedMovement ?? data.movement;

  const handleSaveMovement = async () => {
    const next = normalizeMovement(draftMovement);
    setIsSaving(true);
    try {
      const updated = await updateCharacterMovement(data._id, next);
      setSavedMovement(normalizeMovement(updated.movement ?? next));
      setEditing(false);
      showSuccess(t.movement.saved);
    } catch {
      showError(t.movement.saveFailed);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelMovement = () => {
    setDraftMovement(normalizeMovement(effectiveMovement));
    setEditing(false);
  };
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
      <div>
        <h4 className="text-xs text-ink-2/50 uppercase tracking-wider mb-3 font-medium">{t.movement.title}</h4>
        {editing ? (
          <div className="space-y-3">
            <MovementEditor value={draftMovement} onChange={setDraftMovement} />
            <div className="flex gap-2">
              <Button type="button" variant="primary" size="sm" onClick={() => void handleSaveMovement()} disabled={isSaving}>
                {t.movement.save}
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={handleCancelMovement} disabled={isSaving}>
                {t.movement.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-ink-2">
              <MovementSummary movement={effectiveMovement} />
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setDraftMovement(normalizeMovement(effectiveMovement));
                setEditing(true);
              }}
            >
              {t.movement.edit}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}