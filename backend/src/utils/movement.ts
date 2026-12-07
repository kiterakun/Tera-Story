import {
  DEFAULT_MOVEMENT,
  MOVEMENT_MODES,
  MOVEMENT_UNITS,
  type IMovement,
  type MovementMode,
  type MovementUnit,
} from '../types/character.types';

/**
 * Validate/normalise a movement payload coming from routes or AI tools.
 *
 * Semantics:
 * - Missing fields fall back to `base` (existing movement or DEFAULT_MOVEMENT),
 *   so partial patches are safe.
 * - `range: 0` means unlimited travel (teleport/godlike); unit 'vũ trụ' also
 *   resolves to Infinity in movementGraph.toKm.
 * - `costPerKm` must be a finite number > 0 when provided.
 * - Empty `conditions` string clears the condition.
 */

/** One-line movement summary for agent prompts, e.g. "flight, range 50 km". */
export function formatMovement(movement: IMovement): string {
  const range = movement.range === 0 ? 'unlimited range' : `range ${movement.range} ${movement.unit}`;
  const cost =
    movement.costPerKm !== undefined && movement.costPerKm !== 1
      ? `, costPerKm ${movement.costPerKm}`
      : '';
  const conditions = movement.conditions ? `, requires: ${movement.conditions}` : '';
  return `${movement.mode}, ${range}${cost}${conditions}`;
}

export type MovementParseResult =
  | { ok: true; value: IMovement }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseMovement(input: unknown, base?: IMovement): MovementParseResult {
  if (!isRecord(input)) {
    return { ok: false, error: 'movement must be an object' };
  }

  const fallback: IMovement = base ?? DEFAULT_MOVEMENT;
  const next: IMovement = { ...fallback };

  if (input.mode !== undefined) {
    if (typeof input.mode !== 'string' || !(MOVEMENT_MODES as readonly string[]).includes(input.mode)) {
      return { ok: false, error: `movement.mode must be one of: ${MOVEMENT_MODES.join(', ')}` };
    }
    next.mode = input.mode as MovementMode;
  }

  if (input.range !== undefined) {
    const range = typeof input.range === 'string' ? Number(input.range) : input.range;
    if (typeof range !== 'number' || !Number.isFinite(range) || range < 0) {
      return { ok: false, error: 'movement.range must be a finite number >= 0 (0 = unlimited)' };
    }
    next.range = range;
  }

  if (input.unit !== undefined) {
    if (typeof input.unit !== 'string' || !(MOVEMENT_UNITS as readonly string[]).includes(input.unit)) {
      return { ok: false, error: `movement.unit must be one of: ${MOVEMENT_UNITS.join(', ')}` };
    }
    next.unit = input.unit as MovementUnit;
  }

  if (input.costPerKm !== undefined) {
    const cost = typeof input.costPerKm === 'string' ? Number(input.costPerKm) : input.costPerKm;
    if (typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0) {
      return { ok: false, error: 'movement.costPerKm must be a finite number > 0' };
    }
    next.costPerKm = cost;
  }

  if (input.conditions !== undefined) {
    if (typeof input.conditions !== 'string') {
      return { ok: false, error: 'movement.conditions must be a string' };
    }
    const conditions = input.conditions.trim();
    if (conditions.length > 200) {
      return { ok: false, error: 'movement.conditions must be at most 200 characters' };
    }
    if (conditions) {
      next.conditions = conditions;
    } else {
      delete next.conditions;
    }
  }

  return { ok: true, value: next };
}
