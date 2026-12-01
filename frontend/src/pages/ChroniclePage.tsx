/**
 * /chronicle/:playthroughId — the playthrough's recap timeline.
 *
 * This is a PLAYTHROUGH-scoped page, so the context strip at the top says
 * which playthrough you are in and links back to its reader using the real
 * route param (never a bare `/`, never a world-scoped detour).
 *
 * BE-03 honesty: the backend looks chapters up by `arcIndex`, a field the
 * `Chapter` model does not have, so every arc's `sceneCount` comes back 0
 * and its `keyScenes` is always empty. Printing "0 cảnh" would be a lie
 * about the reader's progress, so those slots read "đang cập nhật" and the
 * expander that depends on the count is not offered. `totalScenes`,
 * `totalChoices` and `totalCombats` are counted across all chapters and
 * stay accurate, so they are still shown as numbers.
 */

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookOpen, GitBranch, Swords, Clock, ScrollText, Image as ImageIcon } from 'lucide-react';
import { useChronicle } from '../hooks/useChronicle';
import { ExportMenu } from '../components/ExportMenu';
import { ShareDialog } from '../components/ShareDialog';
import {
  resolveChroniclePhase,
  resolveCurrentArcIndex,
  resolveSceneCountLabel,
  shouldOfferExpander,
  resolveStatValue,
  resolvePlayTimeLabel,
  resolveReaderTarget,
  isSceneCountTrustworthy,
} from '../components/chronicle/chronicle.contract';
import { Button, Card, Spinner } from '../design-system';
import { useTranslation } from '../i18n';

function StatTile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BookOpen;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 text-center">
      <Icon size={20} className="mx-auto text-accent" aria-hidden="true" />
      <p className="mt-2 font-display text-2xl font-semibold text-ink">{value}</p>
      <p className="text-xs text-ink-2">{label}</p>
    </div>
  );
}

function ChronicleSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-8 h-8 w-64 animate-pulse rounded bg-surface-2" />
      <div className="space-y-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="relative pl-8">
            <div className="absolute left-0 top-1.5 h-4 w-4 animate-pulse rounded-full bg-surface-2" />
            <div className="h-5 w-48 animate-pulse rounded bg-surface-2" />
            <div className="mt-2 h-4 w-full animate-pulse rounded bg-surface-2" />
            <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-surface-2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ChroniclePage() {
  const t = useTranslation();
  const { playthroughId } = useParams<{ playthroughId: string }>();
  const { chronicle, isLoading, error, refetch } = useChronicle(playthroughId ?? '');
  const [shareOpen, setShareOpen] = useState(false);

  const arcs = chronicle?.chronicle?.arcSummaries ?? [];
  const stats = chronicle?.chronicle?.stats;
  const phase = resolveChroniclePhase({
    isLoading,
    error,
    hasChronicle: Boolean(chronicle?.chronicle),
    arcCount: arcs.length,
  });
  const readerTarget = resolveReaderTarget(playthroughId);
  const currentArc = resolveCurrentArcIndex(arcs.length, chronicle?.status);

  if (phase === 'loading') return <ChronicleSkeleton />;

  if (phase === 'error') {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-sm text-ink-2">{error}</p>
        <Button variant="primary" size="md" onClick={refetch} className="mt-4">
          {t.chronicle.retry}
        </Button>
      </div>
    );
  }

  const name = chronicle?.playthroughName ?? t.chronicle.title;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Context strip — this page belongs to one playthrough. */}
      <nav className="mb-6 flex flex-wrap items-center gap-2 text-sm" aria-label={t.context.breadcrumb}>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-2">
          {t.chronicle.inPlaythrough}
        </span>
        <span className="text-ink-2">{name}</span>
        <Link
          to={readerTarget}
          className="ml-auto inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-accent hover:text-accent/80"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          {t.chronicle.backToReader}
        </Link>
      </nav>

      <header className="mb-8">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
          {t.context.playthroughRegion}
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">
          {t.chronicle.openChronicle.replace('{name}', name)}
        </h1>
        <p className="mt-2 text-sm text-narration">
          {chronicle?.status === 'completed' ? t.chronicle.completed : t.chronicle.inProgress}
        </p>
      </header>

      {(phase === 'no-chronicle' || phase === 'no-arcs') && (
        <Card variant="panel" className="py-16 text-center">
          <ScrollText className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
          <p className="mt-4 font-read text-lg text-ink">{t.chronicle.empty}</p>
          <p className="mt-1 text-sm text-ink-2">
            {phase === 'no-chronicle' ? t.chronicle.emptyHint : t.chronicle.noArcData}
          </p>
          {/* The way out stays inside this playthrough. */}
          <Link
            to={readerTarget}
            className="mt-6 inline-flex min-h-[44px] items-center text-sm font-medium text-accent hover:text-accent/80"
          >
            {t.chronicle.backToReader}
          </Link>
        </Card>
      )}

      {phase === 'ready' && (
        <>
          {/* Stats — totals are counted across all chapters and are trustworthy;
              a missing value renders "—" rather than a confident 0. */}
          <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatTile
              icon={BookOpen}
              label={t.chronicle.sceneLabel}
              value={resolveStatValue(stats?.totalScenes)}
            />
            <StatTile
              icon={GitBranch}
              label={t.chronicle.choiceLabel}
              value={resolveStatValue(stats?.totalChoices)}
            />
            <StatTile
              icon={Swords}
              label={t.chronicle.battleLabel}
              value={resolveStatValue(stats?.totalCombats)}
            />
            <StatTile
              icon={Clock}
              label={t.chronicle.timeLabel}
              value={resolvePlayTimeLabel(stats?.totalPlayTimeMinutes, (c) =>
                t.chronicle.timeUnit.replace('{count}', String(c)),
              )}
            />
          </div>

          <p className="mb-6 text-xs text-ink-2">{t.chronicle.statsUpdating}</p>

          <div className="mb-10">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-ink-2">
              {t.chronicle.title}
            </h2>
            <ol className="space-y-0">
              {arcs.map((arc, idx) => (
                <li key={arc.arcId} className="relative pl-8">
                  {/* Timeline rail + dot */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1.5 h-4 w-4 rounded-full border-2 ${
                      idx === currentArc
                        ? 'border-accent bg-accent/20'
                        : isSceneCountTrustworthy(arc)
                          ? 'border-accent bg-accent'
                          : 'border-line bg-surface-2'
                    }`}
                  />
                  {idx < arcs.length - 1 && (
                    <span aria-hidden="true" className="absolute left-1.5 top-5 h-full w-0.5 bg-line" />
                  )}

                  <div className="pb-8">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-display text-lg font-semibold text-ink">{arc.title}</h3>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          idx === currentArc ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success'
                        }`}
                      >
                        {idx === currentArc ? t.chronicle.arcWriting : t.chronicle.arcComplete}
                      </span>
                      <span className="text-xs text-ink-2">
                        {t.chronicle.arcLabel.replace('{count}', String(idx + 1))}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs text-ink-2">
                        {resolveSceneCountLabel(arc, t.chronicle.sceneCountUpdating)} {t.chronicle.scenes}
                      </span>
                    </div>

                    <p className="mt-2 font-read text-sm leading-relaxed text-narration">{arc.summary}</p>

                    {arc.keyScenes.length > 0 && (
                      <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
                        {arc.keyScenes.map((scene) => (
                          <li
                            key={scene.sceneId}
                            className="shrink-0 overflow-hidden rounded-lg border border-line bg-surface-2"
                            title={scene.title}
                          >
                            {scene.thumbnailUrl ? (
                              <img
                                src={scene.thumbnailUrl}
                                alt={scene.title}
                                className="h-12 w-12 object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <span className="flex h-12 w-12 items-center justify-center text-ink-2">
                                <ImageIcon size={18} aria-hidden="true" />
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {shouldOfferExpander(arc) && (
                      <p className="mt-2 text-xs text-ink-2">
                        {t.chronicle.seeAll.replace('{count}', String(arc.sceneCount))}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <Card variant="panel" className="p-6">
            <h2 className="font-display text-lg text-ink">{t.chronicle.exportTitle}</h2>
            <p className="mb-4 text-sm text-ink-2">{t.chronicle.exportHint}</p>
            {playthroughId ? (
              <ExportMenu playthroughId={playthroughId} playthroughName={chronicle?.playthroughName} />
            ) : null}
          </Card>

          <Card variant="panel" className="mt-4 p-6">
            <h2 className="font-display text-lg text-ink">{t.chronicle.shareSectionTitle}</h2>
            <p className="mb-4 text-sm text-ink-2">{t.chronicle.shareExpiry}</p>
            <Button variant="secondary" size="sm" onClick={() => setShareOpen(true)}>
              {t.chronicle.share}
            </Button>
          </Card>
        </>
      )}

      {isLoading && (
        <div className="flex justify-center py-10">
          <Spinner size="lg" label={t.chronicle.title} />
        </div>
      )}

      <ShareDialog
        playthroughId={playthroughId ?? ''}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}