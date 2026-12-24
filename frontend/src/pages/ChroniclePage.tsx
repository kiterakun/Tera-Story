/**
 * /chronicle/:playthroughId — illustrated travel-journal recap timeline.
 *
 * Playthrough-scoped: preserves exact context strip linking back to `/play/:id`,
 * truthful stats (dashes for missing values, real 0 scene counts), arc timeline
 * with key-scene plates, accessible ExportMenu (PDF/Markdown/ePub), and
 * expiring ShareDialog.
 */

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookOpen, GitBranch, Swords, Clock, ScrollText, Image as ImageIcon, Share2 } from 'lucide-react';
import { useChronicle } from '../hooks/useChronicle';
import { ExportMenu } from '../components/ExportMenu';
import { ShareDialog } from '../components/ShareDialog';
import {
  resolveChroniclePhase,
  resolveCurrentArcIndex,
  shouldOfferExpander,
  resolveStatValue,
  resolvePlayTimeLabel,
  resolveReaderTarget,
} from '../components/chronicle/chronicle.contract';
import { Button, Card, Spinner } from '../design-system';
import { useTranslation } from '../i18n';
import { ThemeArtwork } from '../components/journal/ThemeArtwork';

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
    <div className="rd-card border border-line bg-surface p-4 text-center sm:p-5">
      <Icon size={18} className="mx-auto text-accent" aria-hidden="true" />
      <p className="mt-2 font-display text-2xl font-medium text-ink tabular-nums sm:text-3xl">
        {value}
      </p>
      <p className="mt-0.5 text-xs text-ink-2">{label}</p>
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
        <Button variant="primary" size="md" onClick={refetch} className="mt-5">
          {t.chronicle.retry}
        </Button>
      </div>
    );
  }

  const name = chronicle?.playthroughName ?? t.chronicle.title;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Playthrough context strip */}
      <nav
        className="mb-6 flex flex-wrap items-center gap-2 border-b border-line pb-4 text-sm"
        aria-label={t.context.breadcrumb}
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
          {t.chronicle.inPlaythrough}
        </span>
        <span className="font-medium text-ink-2">{name}</span>
        <Link
          to={readerTarget}
          className="ml-auto inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-accent underline-offset-4 hover:underline"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          {t.chronicle.backToReader}
        </Link>
      </nav>

      {/* Subtle illustrated folio header */}
      <ThemeArtwork
        variant="strip"
        className="mb-8 h-28 w-full rd-card sm:h-40"
      />

      <header className="mb-8 border-b border-line pb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {t.context.playthroughRegion}
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-5xl">
          {chronicle?.playthroughName ? t.chronicle.openChronicle.replace('{name}', name) : t.chronicle.title}
        </h1>
        <p className="mt-3 text-sm text-narration">
          {chronicle?.status === 'completed' ? t.chronicle.completed : t.chronicle.inProgress}
        </p>
      </header>

      {(phase === 'no-chronicle' || phase === 'no-arcs') && (
        <Card variant="quiet" className="rd-card py-16 text-center">
          <ScrollText className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
          <p className="mt-4 font-display text-xl text-ink">{t.chronicle.empty}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">
            {phase === 'no-chronicle' ? t.chronicle.emptyHint : t.chronicle.noArcData}
          </p>
          <Link
            to={readerTarget}
            className="mt-6 inline-flex min-h-[44px] items-center rd-control border border-line bg-surface px-5 text-sm font-medium text-accent transition-colors duration-fast hover:border-accent"
          >
            {t.chronicle.backToReader}
          </Link>
        </Card>
      )}

      {phase === 'ready' && (
        <>
          {/* Truthful stats ledger */}
          <div className="mb-3 grid grid-cols-2 gap-3.5 sm:gap-4 md:grid-cols-4">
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

          <p className="mb-10 text-xs text-ink-2">{t.chronicle.statsUpdating}</p>

          {/* Arc milestone timeline */}
          <div className="mb-12">
            <h2 className="mb-6 text-xs font-semibold uppercase tracking-[0.2em] text-ink-2">
              {t.chronicle.title}
            </h2>
            <ol className="space-y-0">
              {arcs.map((arc, idx) => (
                <li key={arc.arcId} className="relative pl-9">
                  {/* Timeline rail + milestone marker */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1.5 h-4 w-4 rounded-full border-2 ${
                      idx === currentArc
                        ? 'border-accent bg-accent-soft'
                        : 'border-accent bg-accent'
                    }`}
                  />
                  {idx < arcs.length - 1 && (
                    <span aria-hidden="true" className="absolute left-[7px] top-6 bottom-0 w-px bg-line" />
                  )}

                  <div className="pb-10">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-semibold uppercase tracking-widest text-accent tabular-nums">
                        {t.chronicle.arcLabel.replace('{count}', String(idx + 1))}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                          idx === currentArc ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'
                        }`}
                      >
                        {idx === currentArc ? t.chronicle.arcWriting : t.chronicle.arcComplete}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs text-ink-2 tabular-nums">
                        {arc.sceneCount} {t.chronicle.scenes}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-xl font-medium tracking-tight text-ink sm:text-2xl">
                      {arc.title}
                    </h3>

                    <p className="mt-2.5 max-w-[68ch] font-read text-base leading-relaxed text-narration">
                      {arc.summary}
                    </p>

                    {arc.keyScenes.length > 0 && (
                      <ul className="mt-4 flex gap-2.5 overflow-x-auto pb-1">
                        {arc.keyScenes.map((scene) => (
                          <li
                            key={scene.sceneId}
                            className="shrink-0 overflow-hidden rd-control border border-line bg-surface-2"
                            title={scene.title}
                          >
                            {scene.thumbnailUrl ? (
                              <img
                                src={scene.thumbnailUrl}
                                alt={scene.title}
                                className="h-14 w-16 object-cover sm:h-16 sm:w-20"
                                loading="lazy"
                              />
                            ) : (
                              <span className="flex h-14 w-16 items-center justify-center text-ink-2 sm:h-16 sm:w-20">
                                <ImageIcon size={18} aria-hidden="true" />
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {shouldOfferExpander(arc) && (
                      <p className="mt-2.5 text-xs text-ink-2 tabular-nums">
                        {t.chronicle.seeAll.replace('{count}', String(arc.sceneCount))}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Export & Share actions */}
          <div className="grid gap-4 border-t border-line pt-8 md:grid-cols-2">
            <Card variant="quiet" className="rd-card flex flex-col justify-between p-6">
              <div>
                <h2 className="font-display text-xl font-medium text-ink">{t.chronicle.exportTitle}</h2>
                <p className="mt-1.5 mb-5 text-sm leading-relaxed text-ink-2">{t.chronicle.exportHint}</p>
              </div>
              <div>
                {playthroughId ? (
                  <ExportMenu playthroughId={playthroughId} playthroughName={chronicle?.playthroughName} />
                ) : null}
              </div>
            </Card>

            <Card variant="quiet" className="rd-card flex flex-col justify-between p-6">
              <div>
                <h2 className="font-display text-xl font-medium text-ink">{t.chronicle.shareSectionTitle}</h2>
                <p className="mt-1.5 mb-5 text-sm leading-relaxed text-ink-2">{t.chronicle.shareExpiry}</p>
              </div>
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShareOpen(true)}
                  leftIcon={<Share2 className="h-4 w-4" aria-hidden="true" />}
                >
                  {t.chronicle.share}
                </Button>
              </div>
            </Card>
          </div>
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
