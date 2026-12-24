import { useTranslation } from '../../i18n';
import type { World, ResourceTemplate } from '../../services/worldApi';
import { BookplateFallback } from '../../components/journal/BookplateFallback';

interface WizardSummaryProps {
  world: World;
  resources: ResourceTemplate[];
  specialCount: number;
  organizationCount: number;
}

export function WizardSummary({ world, resources, specialCount, organizationCount }: WizardSummaryProps) {
  const t = useTranslation();
  const genreLabels = t.worldTemplates.genres as Record<string, string>;
  const genreLabel = genreLabels[world.genre] ?? world.genre;
  const displayName = world.name?.trim() || t.worldCreate.unnamed;

  return (
    <div className="bg-surface border border-line rounded-[var(--radius-card,var(--radius-lg))] overflow-hidden">
      <div className="aspect-[3/2] border-b border-line">
        <BookplateFallback title={displayName} kicker={genreLabel} />
      </div>

      <div className="p-5 space-y-4">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-ink-2">
            {t.worldCreate.summaryTitle}
          </p>
          <h3 className="mt-1 font-display text-lg font-medium text-ink break-words">
            {displayName}
          </h3>
          <p className="text-xs text-ink-2 mt-0.5">{genreLabel}</p>
          {world.description && (
            <p className="mt-2.5 text-xs text-ink-2 leading-relaxed line-clamp-4 break-words">
              {world.description}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-2.5 pt-3 border-t border-line">
          <div className="p-2.5 bg-surface-2 rounded-[var(--radius,var(--radius-sm))] border border-line text-center">
            <dt className="text-[10px] uppercase tracking-wider text-ink-2 mb-0.5 truncate">
              {t.worldCreate.resourceTemplatesStep}
            </dt>
            <dd className="text-lg font-display font-medium text-accent tabular-nums">
              {resources.length}
            </dd>
          </div>
          <div className="p-2.5 bg-surface-2 rounded-[var(--radius,var(--radius-sm))] border border-line text-center">
            <dt className="text-[10px] uppercase tracking-wider text-ink-2 mb-0.5 truncate">
              {t.worldCreate.specialItemsStep}
            </dt>
            <dd className="text-lg font-display font-medium text-accent tabular-nums">
              {specialCount}
            </dd>
          </div>
        </dl>

        <p className="text-xs text-ink-2 text-center tabular-nums">
          {t.worldCreate.organizationCount.replace('{count}', String(organizationCount))}
        </p>
      </div>
    </div>
  );
}
