import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Compass, Copy, Play } from 'lucide-react';
import { useTranslation } from '../i18n';
import { Button } from '../design-system';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getImageUrl } from '../utils/url';
import { showSuccess, showError } from '../lib/toast';
import {
  getPublicWorld,
  forkPublicWorld,
  forkPublicPlaythrough,
  type DiscoverWorldDetail,
} from '../services/discoverApi';
import { BookplateFallback } from '../components/journal/BookplateFallback';

const STATUS_KEY: Record<string, 'active' | 'paused' | 'completed'> = {
  active: 'active',
  paused: 'paused',
  completed: 'completed',
};

/** Public world detail: the world folio plus its shared playthroughs, each copyable. */
export default function DiscoverWorldPage() {
  const t = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<DiscoverWorldDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [forkingWorld, setForkingWorld] = useState(false);
  const [forkingPt, setForkingPt] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!id) return;
    let active = true;
    setIsLoading(true);
    setError(false);
    getPublicWorld(id)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleForkWorld = async () => {
    if (!id || forkingWorld) return;
    setForkingWorld(true);
    try {
      const { worldId } = await forkPublicWorld(id);
      showSuccess(t.discover.forked);
      navigate(`/worlds/${worldId}`);
    } catch {
      showError(t.discover.forkFailed);
      setForkingWorld(false);
    }
  };

  const handleForkPlaythrough = async (playthroughId: string) => {
    if (forkingPt !== null) return;
    setForkingPt(playthroughId);
    try {
      const { worldId, playthroughId: newPt } = await forkPublicPlaythrough(playthroughId);
      showSuccess(t.discover.forked);
      navigate(`/worlds/${worldId}/playthroughs/${newPt}`);
    } catch {
      showError(t.discover.forkFailed);
      setForkingPt(null);
    }
  };

  const genreLabel = (g: string): string =>
    (t.worldTemplates.genres as Record<string, string>)[g] ?? g;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <LoadingSkeleton variant="detail" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-surface-2">
          <Compass size={26} className="text-ink-2" aria-hidden="true" />
        </div>
        <p className="mb-6 text-sm text-ink-2 sm:text-base">{t.discover.loadFailed}</p>
        <Button
          href="/discover"
          variant="secondary"
          leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
        >
          {t.discover.backToDiscover}
        </Button>
      </div>
    );
  }

  const { world, playthroughs } = detail;
  const localizedGenre = genreLabel(world.genre);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <nav className="mb-6">
        <Link
          to="/discover"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-2 transition-colors duration-fast hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg rounded-lg"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t.discover.backToDiscover}
        </Link>
      </nav>

      {/* World folio */}
      <header className="mb-10 overflow-hidden rd-card border border-line bg-surface shadow-sm">
        <div className="aspect-[2/1] w-full overflow-hidden bg-surface-2">
          {world.imageUrl ? (
            <img
              src={getImageUrl(world.imageUrl)}
              alt={world.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <BookplateFallback title={world.name} kicker={localizedGenre} />
          )}
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            <span>{t.discover.eyebrow}</span>
            <span aria-hidden="true" className="text-line">·</span>
            <span className="text-ink-2">{localizedGenre}</span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-5xl">
            {world.name}
          </h1>
          <p className="mt-4 max-w-[68ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2 sm:text-base">
            {world.description || t.worldDetail.noDescription}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-line pt-6">
            <Button
              variant="primary"
              size="md"
              onClick={handleForkWorld}
              loading={forkingWorld}
              className="rd-control"
              leftIcon={<Copy className="h-4 w-4" aria-hidden="true" />}
            >
              {forkingWorld ? t.discover.forking : t.discover.fork}
            </Button>
            <p className="text-xs text-ink-2">{t.discover.privateNote}</p>
          </div>
        </div>
      </header>

      {/* Shared playthroughs — clearly separated from copying the world template */}
      <section aria-labelledby="discover-pt-heading" className="border-t border-line pt-8">
        <div className="mb-5 flex items-baseline justify-between gap-4">
          <h2 id="discover-pt-heading" className="flex items-center gap-2.5 font-display text-2xl font-medium text-ink">
            <BookOpen size={20} className="text-accent shrink-0" aria-hidden="true" />
            {t.discover.playthroughs}
          </h2>
          <span className="text-sm text-ink-2 tabular-nums">({playthroughs.length})</span>
        </div>

        {playthroughs.length === 0 ? (
          <div className="rd-card border border-dashed border-line bg-surface/50 py-12 text-center text-sm text-ink-2">
            {t.discover.noPlaythroughs}
          </div>
        ) : (
          <ul role="list" className="divide-y divide-line rd-card border border-line bg-surface">
            {playthroughs.map((pt) => {
              const statusKey = STATUS_KEY[pt.status] ?? 'active';
              const statusLabel =
                (t.worldDetail as unknown as Record<string, string>)[statusKey] ?? pt.status;
              const isForking = forkingPt === pt._id;
              return (
                <li
                  key={pt._id}
                  className="flex flex-wrap items-center gap-4 px-5 py-4 transition-colors duration-fast hover:bg-surface-2/50"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent/25 bg-accent-soft">
                    <Play size={15} className="text-accent" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-medium text-ink">{pt.name}</p>
                    <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                      {t.discover.chapters.replace('{count}', String(pt.chapterCount))} · {statusLabel}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleForkPlaythrough(pt._id)}
                    loading={isForking}
                    disabled={forkingPt !== null && !isForking}
                    className="rd-control"
                    leftIcon={isForking ? undefined : <Copy className="h-4 w-4" aria-hidden="true" />}
                  >
                    {isForking ? t.discover.forking : t.discover.forkPlay}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
