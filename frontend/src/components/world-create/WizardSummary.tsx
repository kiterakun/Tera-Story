import { useTranslation } from '../../i18n';
import { Check } from 'lucide-react';
import type { World, ResourceTemplate } from '../../services/worldApi';

interface WizardSummaryProps {
  world: World;
  resources: ResourceTemplate[];
  specialCount: number;
  organizationCount: number;
}

export function WizardSummary({ world, resources, specialCount, organizationCount }: WizardSummaryProps) {
  const t = useTranslation();

  const tile = (label: string, value: string) => (
    <div className="p-3 bg-surface-2 rounded-xl border border-line text-center">
      <p className="text-[10px] uppercase tracking-wider text-ink-2 mb-1">{label}</p>
      <p className="text-lg font-display text-accent">{value}</p>
    </div>
  );

  const row = (label: string, value: string) => (
    <div className="p-3 bg-surface-2 rounded-xl border border-line">
      <p className="text-[10px] uppercase tracking-wider text-ink-2 mb-1">{label}</p>
      <p className="text-sm text-ink font-medium truncate">{value}</p>
    </div>
  );

  return (
    <div className="bg-surface border border-line rounded-2xl p-5">
      <h3 className="text-sm font-display text-ink mb-4 flex items-center gap-2">
        <Check size={16} className="text-accent" aria-hidden="true" />
        {t.worldCreate.summaryTitle}
      </h3>
      <div className="space-y-3">
        {row(t.worldCreate.worldName, world.name || t.worldCreate.unnamed)}
        {row(t.worldCreate.genre, world.genre)}
        <div className="grid grid-cols-2 gap-2">
          {tile(t.worldCreate.resourceTemplates, String(resources.length))}
          {tile(t.worldCreate.specialItemTemplates, String(specialCount))}
        </div>
        <p className="text-[10px] text-ink-2 text-center">
          {t.worldCreate.organizationCount.replace('{count}', String(organizationCount))}
        </p>
      </div>
    </div>
  );
}