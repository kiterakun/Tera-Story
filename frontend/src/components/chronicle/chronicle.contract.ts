/**
 * Chronicle presentation contract — pure helpers + phase derivation.
 *
 * Separated from `useChronicle` for the same reason as
 * `gallery.contract.ts`: page tests mock the hook module wholesale, and an
 * auto-mock turns every export of a mocked module into `vi.fn()`. Any
 * helper living beside the fetch hook would silently return `undefined`
 * and the page would render the wrong state with no error.
 */

import type { ArcSummary } from '../../services/chronicleApi';

export type ChroniclePhase = 'loading' | 'error' | 'no-chronicle' | 'no-arcs' | 'ready';

/**
 * Five states, because "no chronicle cache yet" and "chronicle exists but
 * has no arcs" are different messages: the first means the user has not
 * played, the second means the arc data has not been written.
 */
export function resolveChroniclePhase(input: {
  isLoading: boolean;
  error: string | null;
  hasChronicle: boolean;
  arcCount: number;
}): ChroniclePhase {
  if (input.isLoading) return 'loading';
  if (input.error) return 'error';
  if (!input.hasChronicle) return 'no-chronicle';
  if (input.arcCount === 0) return 'no-arcs';
  return 'ready';
}

/**
 * BE-03: the backend queries `Chapter.find({ playthroughId, arcIndex })`,
 * but the `Chapter` model has no `arcIndex` field (it has `arcId`), so
 * every per-arc lookup comes back empty. `sceneCount` therefore reads 0
 * and `keyScenes` is always `[]` for every arc.
 *
 * The page must not print "0 cảnh" — that is a lie about the user's
 * progress. When sceneCount is 0 the honest copy is "đang cập nhật".
 */
export function isSceneCountTrustworthy(arc: ArcSummary): boolean {
  return arc.sceneCount > 0;
}

/** The value shown for an arc's scene count. */
export function resolveSceneCountLabel(arc: ArcSummary, updatingLabel: string): string {
  return isSceneCountTrustworthy(arc) ? String(arc.sceneCount) : updatingLabel;
}

/** Whether the arc has thumbnails we can honestly show. */
export function hasKeyScenes(arc: ArcSummary): boolean {
  return arc.keyScenes.length > 0;
}

/**
 * BE-03 companion: the "N more scenes" expander relies on sceneCount, so
 * it is meaningless when the count is 0 — there may well be more scenes,
 * we simply cannot count them yet.
 */
export function shouldOfferExpander(arc: ArcSummary): boolean {
  return isSceneCountTrustworthy(arc) && arc.sceneCount > arc.keyScenes.length;
}

/** The stats row: any missing value renders as "—", never a wrong 0. */
export function resolveStatValue(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '—';
}

/** Total play time, with the same honesty rule (minutes may be absent). */
export function resolvePlayTimeLabel(
  minutes: number | null | undefined,
  format: (count: number) => string,
): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) return '—';
  return format(Math.round(minutes));
}

/** Which arc gets the "đang viết" marker — the last one of an active run. */
export function resolveCurrentArcIndex(
  arcCount: number,
  status: string | null | undefined,
): number {
  if (arcCount === 0) return -1;
  if (status === 'active') return arcCount - 1;
  return -1;
}

/**
 * Back link target — the reader of the SAME playthrough, built from the
 * route param. Never a bare `/` or `/worlds`, and never a world-scoped
 * view masquerading as the same context.
 */
export function resolveReaderTarget(playthroughId: string | undefined): string {
  return playthroughId ? `/play/${playthroughId}` : '/worlds';
}

/** Per-arc status badge, mirroring Design/chronicle.html. */
export function resolveArcStatus(
  isCurrent: boolean,
): 'writing' | 'complete' {
  return isCurrent ? 'writing' : 'complete';
}

/** i18n key for an arc badge, chosen by its state. */
export function arcStatusKey(state: 'writing' | 'complete'): string {
  return state === 'writing' ? 'arcWriting' : 'arcComplete';
}

/** Ordered exporters — the API only accepts pdf | md | epub. */
export const EXPORT_FORMATS = ['pdf', 'md', 'epub'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export function exportExtension(format: ExportFormat): string {
  switch (format) {
    case 'md':
      return 'md';
    case 'epub':
      return 'epub';
    default:
      return 'pdf';
  }
}

/** Filename for a downloaded export — the API does not send a filename. */
export function exportFileName(playthroughId: string, format: ExportFormat, playthroughName?: string): string {
  const base = (playthroughName || 'playthrough').replace(/[^A-Za-z0-9-_]+/g, '_').slice(0, 64);
  return `${base || 'playthrough'}-${playthroughId || 'unknown'}.${exportExtension(format)}`;
}

/** Is any export currently in flight? */
export function isExportBusy(busy: ExportFormat | null): boolean {
  return busy !== null;
}