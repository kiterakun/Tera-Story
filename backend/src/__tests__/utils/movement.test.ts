import { parseMovement, formatMovement } from '../../utils/movement';
import { DEFAULT_MOVEMENT } from '../../types/character.types';

describe('movement utils', () => {
  it('fills defaults for missing fields', () => {
    const res = parseMovement({ mode: 'flight' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toMatchObject({ mode: 'flight', range: DEFAULT_MOVEMENT.range, unit: 'km' });
    }
  });

  it('merges a partial patch over the base movement', () => {
    const res = parseMovement({ range: 0 }, { mode: 'foot', range: 10, unit: 'dặm', costPerKm: 2 });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toMatchObject({ mode: 'foot', range: 0, unit: 'dặm', costPerKm: 2 });
    }
  });

  it('clears conditions on empty string', () => {
    const res = parseMovement({ conditions: '  ' }, { mode: 'portal', range: 0, unit: 'custom', conditions: 'open' });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.conditions).toBeUndefined();
  });

  it('rejects invalid mode, unit, range and cost', () => {
    expect(parseMovement({ mode: 'rocket' })).toMatchObject({ ok: false });
    expect(parseMovement({ unit: 'parsecs' })).toMatchObject({ ok: false });
    expect(parseMovement({ range: -5 })).toMatchObject({ ok: false });
    expect(parseMovement({ range: 'far' })).toMatchObject({ ok: false });
    expect(parseMovement({ costPerKm: 0 })).toMatchObject({ ok: false });
    expect(parseMovement('flight')).toMatchObject({ ok: false });
  });

  it('formats summaries, including unlimited range', () => {
    expect(formatMovement({ mode: 'foot', range: 10, unit: 'km' })).toBe('foot, range 10 km');
    expect(formatMovement({ mode: 'teleport', range: 0, unit: 'custom' })).toBe('teleport, unlimited range');
    expect(
      formatMovement({ mode: 'flight', range: 50, unit: 'km', costPerKm: 0.5, conditions: 'calm wind' }),
    ).toBe('flight, range 50 km, costPerKm 0.5, requires: calm wind');
  });
});
