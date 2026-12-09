import { Footprints } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { CharacterMovement } from '../../types/entities';
import { normalizeMovement } from './movement';

/**
 * Read-only travel summary. Travel capability is AI-managed (the story grants
 * flight/teleport/a mount through its tools) — players cannot hand-edit it,
 * so this component never renders an editor. The note under the summary
 * explains that in UI copy.
 */
export function MovementSummary({ movement }: { movement?: CharacterMovement }) {
  const t = useTranslation();
  const m = normalizeMovement(movement);
  const rangeLabel = m.range === 0 ? t.movement.unlimited : `${m.range} ${t.movement.units[m.unit]}`;
  const costLabel =
    m.costPerKm !== undefined && m.costPerKm !== 1 ? ` · ×${m.costPerKm}` : '';
  return (
    <span className="inline-flex items-center gap-1.5">
      <Footprints size={14} className="text-ink-2 shrink-0" aria-hidden="true" />
      <span>
        {t.movement.modes[m.mode]} · {rangeLabel}
        {costLabel}
        {m.conditions ? ` · ${m.conditions}` : ''}
      </span>
    </span>
  );
}
