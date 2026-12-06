import { describe, expect, it } from 'vitest';
import { buildDefaultStats, mergeSuggestedStats } from '../../../components/character/characterStats';
import type { ResourceTemplate } from '../../../types/entities';

describe('characterStats', () => {
  const templates: ResourceTemplate[] = [
    { key: 'HP', type: 'pool', defaultValue: 100, max: 100 },
    { key: 'Mana', type: 'number', defaultValue: 20, min: 0, max: 50 },
    { key: 'Rank', type: 'enum', options: ['A', 'B', 'C'], defaultValue: 'A' },
    { key: 'Note', type: 'text', defaultValue: 'hi' },
    {
      key: 'Attributes',
      type: 'object',
      children: [
        { key: 'Strength', type: 'number', defaultValue: 5, min: 0, max: 20 },
        { key: 'Agility', type: 'number', defaultValue: 7 },
      ],
    },
  ];

  describe('buildDefaultStats', () => {
    it('mirrors the backend defaults (pool v=maxV, enum default, object children)', () => {
      const stats = buildDefaultStats(templates);
      expect(stats.find((s) => s.k === 'HP')).toMatchObject({ v: 100, maxV: 100, t: 'pool' });
      expect(stats.find((s) => s.k === 'Mana')).toMatchObject({ v: 20, t: 'number' });
      expect(stats.find((s) => s.k === 'Rank')).toMatchObject({ v: 'A', t: 'enum' });
      expect(stats.find((s) => s.k === 'Note')).toMatchObject({ v: 'hi', t: 'text' });
      const attrs = stats.find((s) => s.k === 'Attributes');
      expect(attrs?.children?.find((c) => c.k === 'Strength')).toMatchObject({ v: 5 });
      expect(attrs?.children?.find((c) => c.k === 'Agility')).toMatchObject({ v: 7 });
    });
  });

  describe('mergeSuggestedStats', () => {
    it('overlays top-level and nested object values, clamps pool to maxV', () => {
      const merged = mergeSuggestedStats(templates, [
        { k: 'HP', v: 120, t: 'pool', maxV: 90 },
        { k: 'Mana', v: 33 },
        { k: 'Attributes', t: 'object', children: [{ k: 'Strength', v: 18 }] },
      ]);

      // pool v clamped down to maxV
      expect(merged.find((s) => s.k === 'HP')).toMatchObject({ v: 90, maxV: 90 });
      expect(merged.find((s) => s.k === 'Mana')).toMatchObject({ v: 33 });
      const attrs = merged.find((s) => s.k === 'Attributes');
      expect(attrs?.children?.find((c) => c.k === 'Strength')).toMatchObject({ v: 18 });
      // untouched child keeps its default
      expect(attrs?.children?.find((c) => c.k === 'Agility')).toMatchObject({ v: 7 });
    });

    it('ignores unknown keys', () => {
      const merged = mergeSuggestedStats(templates, [{ k: 'Unknown', v: 1 }]);
      expect(merged.find((s) => s.k === 'Unknown')).toBeUndefined();
      expect(merged.find((s) => s.k === 'Mana')).toMatchObject({ v: 20 });
    });
  });
});