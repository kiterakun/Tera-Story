import { Network } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import type { Character, Relationship } from '../../../services/playthroughApi';
import { ROLE } from '../../../design-system/colors';
import type { useTranslation } from '../../../i18n';

interface RelationshipsTabProps {
  relationships: Relationship[];
  characters: Character[];
  setIsRelationshipModalOpen: Dispatch<SetStateAction<boolean>>;
  t: ReturnType<typeof useTranslation>;
}

export function RelationshipsTab({
  relationships,
  characters,
  setIsRelationshipModalOpen,
  t,
}: RelationshipsTabProps) {
  if (relationships.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">{t.storyReader.noRelationships}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 animate-fade-in">
      <button
        onClick={() => setIsRelationshipModalOpen(true)}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-card)] border border-line bg-accent-soft p-4 text-sm font-sans font-medium text-accent shadow-sm transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Network size={16} aria-hidden="true" />
        {t.characterPanel.viewRelationshipWeb}
      </button>

      {relationships.map((rel) => {
        const charA = characters.find((c) => c._id === rel.characterA._id) || rel.characterA;
        const charB = characters.find((c) => c._id === rel.characterB._id) || rel.characterB;
        if (!charA || !charB) return null;

        const intensityColor =
          rel.intensity > 50
            ? ROLE.success.text
            : rel.intensity < -50
              ? ROLE.danger.text
              : 'text-ink-2';

        return (
          <div
            key={`${rel.characterA._id}-${rel.characterB._id}`}
            className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-sm sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
              <div className="flex flex-wrap items-center gap-2 font-display text-base text-ink">
                <span>{charA.name}</span>
                <span className="text-ink-2">&</span>
                <span>{charB.name}</span>
              </div>
              <span className={`text-xs font-mono ${intensityColor}`} aria-label={t.characterPanel.intensityLabel.replace('{value}', String(rel.intensity))}>
                {rel.intensity}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-sans font-medium uppercase tracking-wide text-accent">
                {t.director.relationTypes[rel.type as keyof typeof t.director.relationTypes] ?? rel.type}
              </span>
              <div
                className="flex-1 min-w-[6rem] h-1.5 bg-surface-2 rounded-full overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.abs(rel.intensity)}
                aria-label={t.characterPanel.relationshipStrengthLabel.replace('{value}', String(rel.intensity))}
              >
                <div
                  className={`h-full rounded-full ${rel.intensity > 0 ? 'bg-success-soft' : 'bg-danger-soft'}`}
                  style={{ width: `${Math.abs(rel.intensity)}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
