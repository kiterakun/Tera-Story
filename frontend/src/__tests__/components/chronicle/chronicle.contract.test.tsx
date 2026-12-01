import { describe, expect, it } from 'vitest';
import {
  resolveChroniclePhase,
  isSceneCountTrustworthy,
  resolveSceneCountLabel,
  shouldOfferExpander,
  resolveStatValue,
  resolvePlayTimeLabel,
  resolveCurrentArcIndex,
  resolveReaderTarget,
  exportFileName,
  exportExtension,
  isExportBusy,
  EXPORT_FORMATS,
} from '../../../components/chronicle/chronicle.contract';
import type { ArcSummary } from '../../../services/chronicleApi';

function arc(overrides: Partial<ArcSummary> = {}): ArcSummary {
  return {
    arcId: 'a1',
    title: 'The Beginning',
    summary: 'A journey starts',
    sceneCount: 3,
    keyScenes: [],
    ...overrides,
  };
}

describe('chronicle.contract', () => {
  describe('resolveChroniclePhase', () => {
    it('loading first, error before emptiness', () => {
      expect(resolveChroniclePhase({ isLoading: true, error: 'boom', hasChronicle: false, arcCount: 0 })).toBe('loading');
      expect(resolveChroniclePhase({ isLoading: false, error: 'boom', hasChronicle: false, arcCount: 0 })).toBe('error');
    });

    it('separates "no chronicle cache" from "chronicle without arcs"', () => {
      expect(resolveChroniclePhase({ isLoading: false, error: null, hasChronicle: false, arcCount: 0 })).toBe('no-chronicle');
      expect(resolveChroniclePhase({ isLoading: false, error: null, hasChronicle: true, arcCount: 0 })).toBe('no-arcs');
      expect(resolveChroniclePhase({ isLoading: false, error: null, hasChronicle: true, arcCount: 2 })).toBe('ready');
    });
  });

  describe('BE-03 scene-count honesty', () => {
    it('treats a zero count as untrustworthy, not as "no scenes"', () => {
      expect(isSceneCountTrustworthy(arc({ sceneCount: 0 }))).toBe(false);
      expect(isSceneCountTrustworthy(arc({ sceneCount: 7 }))).toBe(true);
    });

    it('labels a zero count as "updating" instead of printing 0', () => {
      expect(resolveSceneCountLabel(arc({ sceneCount: 0 }), 'đang cập nhật')).toBe('đang cập nhật');
      expect(resolveSceneCountLabel(arc({ sceneCount: 4 }), 'đang cập nhật')).toBe('4');
    });

    it('does not offer an expander built on a zero count', () => {
      // sceneCount is the only input to the "see all N" affordance.
      expect(shouldOfferExpander(arc({ sceneCount: 0 }))).toBe(false);
      expect(shouldOfferExpander(arc({ sceneCount: 9, keyScenes: [] }))).toBe(true);
      expect(shouldOfferExpander(arc({ sceneCount: 3, keyScenes: [{ sceneId: 's', title: 't' }, { sceneId: 's2', title: 't2' }, { sceneId: 's3', title: 't3' }, { sceneId: 's4', title: 't4' }, { sceneId: 's5', title: 't5' }] }))).toBe(false);
    });
  });

  describe('stat honesty', () => {
    it('renders a dash for a missing value, never a confident 0', () => {
      expect(resolveStatValue(0)).toBe('0');
      expect(resolveStatValue(null)).toBe('—');
      expect(resolveStatValue(undefined)).toBe('—');
      expect(resolveStatValue(Number.NaN)).toBe('—');
    });

    it('formats play time from the active locale, or a dash', () => {
      const fmt = (c: number) => `${c}m`;
      expect(resolvePlayTimeLabel(60, fmt)).toBe('60m');
      expect(resolvePlayTimeLabel(59.6, fmt)).toBe('60m');
      expect(resolvePlayTimeLabel(null, fmt)).toBe('—');
    });
  });

  describe('resolveCurrentArcIndex', () => {
    it('marks only the last arc of an active playthrough', () => {
      expect(resolveCurrentArcIndex(3, 'active')).toBe(2);
      expect(resolveCurrentArcIndex(3, 'completed')).toBe(-1);
      expect(resolveCurrentArcIndex(0, 'active')).toBe(-1);
    });
  });

  describe('resolveReaderTarget', () => {
    it('links back to the same playthrough reader from the route param', () => {
      expect(resolveReaderTarget('p1')).toBe('/play/p1');
    });

    it('never falls back to a bare root or a world list', () => {
      // A lost id must not dissolve the context; /worlds is the only safe
      // place because it is user-level, not "guess a playthrough".
      expect(resolveReaderTarget(undefined)).toBe('/worlds');
    });
  });

  describe('export helpers', () => {
    it('offers exactly the three formats the endpoint accepts', () => {
      expect([...EXPORT_FORMATS]).toEqual(['pdf', 'md', 'epub']);
    });

    it('maps a format to its extension', () => {
      expect(exportExtension('pdf')).toBe('pdf');
      expect(exportExtension('md')).toBe('md');
      expect(exportExtension('epub')).toBe('epub');
    });

    it('builds a filename from the name, id, and extension', () => {
      expect(exportFileName('p1', 'md', 'Chronicle của Lan')).toBe('Chronicle_c_a_Lan-p1.md');
      expect(exportFileName('p1', 'pdf', 'a'.repeat(200))).toBe(`${'a'.repeat(64)}-p1.pdf`);
      // Missing id or name must still produce a usable filename, never
      // "undefined.md" or an empty string.
      expect(exportFileName('', 'epub', '')).toBe('playthrough-unknown.epub');
    });

    it('reports busy for any in-flight export, not per format', () => {
      expect(isExportBusy(null)).toBe(false);
      expect(isExportBusy('pdf')).toBe(true);
    });
  });
});