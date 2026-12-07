import {
  DEFAULT_MOVEMENT,
  MOVEMENT_MODES,
  MOVEMENT_UNITS,
  type CharacterMovement,
  type MovementMode,
  type MovementUnit,
} from '../../types/entities';

/** Fill defaults / drop invalid fields from an unknown movement payload. */
export function normalizeMovement(input?: Partial<CharacterMovement> | null): CharacterMovement {
  if (!input) return { ...DEFAULT_MOVEMENT };
  const mode = (MOVEMENT_MODES as readonly string[]).includes(input.mode ?? '')
    ? (input.mode as MovementMode)
    : DEFAULT_MOVEMENT.mode;
  const unit = (MOVEMENT_UNITS as readonly string[]).includes(input.unit ?? '')
    ? (input.unit as MovementUnit)
    : DEFAULT_MOVEMENT.unit;
  const range =
    typeof input.range === 'number' && Number.isFinite(input.range) && input.range >= 0
      ? input.range
      : DEFAULT_MOVEMENT.range;
  const costPerKm =
    typeof input.costPerKm === 'number' && Number.isFinite(input.costPerKm) && input.costPerKm > 0
      ? input.costPerKm
      : undefined;
  const conditions = typeof input.conditions === 'string' && input.conditions.trim()
    ? input.conditions.trim()
    : undefined;
  return {
    mode,
    range,
    unit,
    ...(costPerKm !== undefined ? { costPerKm } : {}),
    ...(conditions ? { conditions } : {}),
  };
}

export function movementEquals(a: CharacterMovement, b: CharacterMovement): boolean {
  return (
    a.mode === b.mode &&
    a.range === b.range &&
    a.unit === b.unit &&
    (a.costPerKm ?? 1) === (b.costPerKm ?? 1) &&
    (a.conditions ?? '') === (b.conditions ?? '')
  );
}
