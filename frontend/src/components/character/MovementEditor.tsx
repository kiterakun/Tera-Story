import { useId, useState } from 'react';
import { Footprints } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Input } from '../../design-system/Input';
import {
  MOVEMENT_MODES,
  MOVEMENT_UNITS,
  type CharacterMovement,
  type MovementMode,
  type MovementUnit,
} from '../../types/entities';
import { normalizeMovement } from './movement';

const SELECT_CLASS =
  'w-full min-h-[44px] bg-bg border border-line rounded-lg px-3 py-2 text-sm text-ink ' +
  'transition-colors duration-fast ease-standard focus:outline-none focus:border-accent ' +
  'focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

interface MovementSelectProps {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

function MovementSelect({ id, label, value, options, onChange }: MovementSelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        className={SELECT_CLASS}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface MovementEditorProps {
  value: CharacterMovement;
  onChange: (value: CharacterMovement) => void;
}

/**
 * Editor for a character's travel capability (mode / range / unit / cost /
 * conditions). Range 0 means unlimited travel (teleport / godlike) — the
 * hint under the range field says so. Numeric fields keep local text while
 * focused so clearing the box to retype does not fight the parent value.
 */
export function MovementEditor({ value, onChange }: MovementEditorProps) {
  const t = useTranslation();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const modeId = `movement-mode-${uid}`;
  const unitId = `movement-unit-${uid}`;

  const [rangeText, setRangeText] = useState(String(value.range));
  const [costText, setCostText] = useState(String(value.costPerKm ?? 1));
  const [rangeFocused, setRangeFocused] = useState(false);
  const [costFocused, setCostFocused] = useState(false);

  // Adjust local text during render when the parent value changes externally
  // (draft resume / reopening the editor) — unless the field is focused.
  const [prevRange, setPrevRange] = useState(value.range);
  if (value.range !== prevRange) {
    setPrevRange(value.range);
    if (!rangeFocused) setRangeText(String(value.range));
  }
  const prevCost = value.costPerKm ?? 1;
  const [prevCostState, setPrevCostState] = useState(prevCost);
  if (prevCost !== prevCostState) {
    setPrevCostState(prevCost);
    if (!costFocused) setCostText(String(prevCost));
  }

  const commitRange = (text: string) => {
    setRangeText(text);
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n) && n >= 0) {
      onChange({ ...value, range: n });
    }
  };

  const commitCost = (text: string) => {
    setCostText(text);
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n) && n > 0) {
      onChange({ ...value, costPerKm: n });
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-2 leading-relaxed">{t.movement.note}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <MovementSelect
          id={modeId}
          label={t.movement.mode}
          value={value.mode}
          options={MOVEMENT_MODES.map((m) => ({ value: m, label: t.movement.modes[m] }))}
          onChange={(v) => onChange({ ...value, mode: v as MovementMode })}
        />
        <MovementSelect
          id={unitId}
          label={t.movement.unit}
          value={value.unit}
          options={MOVEMENT_UNITS.map((u) => ({ value: u, label: t.movement.units[u] }))}
          onChange={(v) => onChange({ ...value, unit: v as MovementUnit })}
        />
        <Input
          label={t.movement.range}
          type="number"
          min={0}
          step="any"
          value={rangeText}
          helperText={t.movement.rangeHint}
          onChange={(e) => commitRange(e.target.value)}
          onFocus={() => setRangeFocused(true)}
          onBlur={() => {
            setRangeFocused(false);
            setRangeText(String(value.range));
          }}
        />
        <Input
          label={t.movement.costPerKm}
          type="number"
          min={0}
          step="any"
          value={costText}
          helperText={t.movement.costPerKmHint}
          onChange={(e) => commitCost(e.target.value)}
          onFocus={() => setCostFocused(true)}
          onBlur={() => {
            setCostFocused(false);
            setCostText(String(value.costPerKm ?? 1));
          }}
        />
      </div>
      <Input
        label={t.movement.conditions}
        type="text"
        value={value.conditions ?? ''}
        placeholder={t.movement.conditionsPlaceholder}
        onChange={(e) =>
          onChange({ ...value, conditions: e.target.value.trim() ? e.target.value : undefined })
        }
      />
    </div>
  );
}

/** One-line travel summary, e.g. "Flight · 50 kilometres (km)" or "Teleport · Unlimited". */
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
