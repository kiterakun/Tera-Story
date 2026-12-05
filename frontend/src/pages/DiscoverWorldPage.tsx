import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Compass, GitFork, Play, BookOpen, ArrowLeft } from 'lucide-react';
import { useTranslation } from '../i18n';
import { Badge, Button } from '../design-system';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getImageUrl } from '../utils/url';
import { showSuccess, showError } from '../lib/toast';
import {
  getPublicWorld,
  forkPublicWorld,
  forkPublicPlaythrough,
  type DiscoverWorldDetail,
} from '../services/discoverApi';

const STATUS_KEY: Record<string, 'active' | 'paused' | 'completed'> = {
  active: 'active',
  paused: 'paused',
  completed: 'completed',
};

/** Public world detail: the world plus its shared playthroughs, each forkable. */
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
    if (!id) return;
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

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8">
        <LoadingSkeleton variant="detail" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-24 text-center">
        <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-5">
          <Compass size={28} className="text-ink-2" aria-hidden="true" />
        </div>
        <p className="text-ink-2 mb-6 text-sm">{t.discover.loadFailed}</p>
        <Button href="/discover" variant="secondary" leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}>
          {t.discover.backToDiscover}
        </Button>
      </div>
    );
  }

  const { world, playthroughs } = detail;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
      <nav className="mb-6">
        <Link
          to="/discover"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t.discover.backToDiscover}
        </Link>
      </nav>

      <header className="mb-8 overflow-hidden rounded-2xl border border-line bg-surface">
        {world.imageUrl && (
          <img src={getImageUrl(world.imageUrl)} alt={world.name} className="block w-full h-auto" />
        )}
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
                {t.discover.eyebrow}
              </p>
              <h1 className="text-3xl sm:text-4xl font-display text-ink mt-1">{world.name}</h1>
            </div>
            <Badge size="sm" shape="square">
              {world.genre}
            </Badge>
          </div>
          <p className="text-ink-2 leading-relaxed mt-3 whitespace-pre-wrap">
            {world.description || t.worldDetail.noDescription}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              variant="primary"
              onClick={handleForkWorld}
              loading={forkingWorld}
              leftIcon={<GitFork className="w-4 h-4" aria-hidden="true" />}
            >
              {t.discover.fork}
            </Button>
          </div>
          <p className="mt-3 text-xs text-ink-2/70">{t.discover.privateNote}</p>
        </div>
      </header>

      <section aria-labelledby="discover-pt-heading">
        <h2 id="discover-pt-heading" className="font-display text-xl text-ink mb-4 flex items-center gap-2">
          <BookOpen size={18} className="text-accent" aria-hidden="true" />
          {t.discover.playthroughs}
          <span className="text-sm text-ink-2">({playthroughs.length})</span>
        </h2>

        {playthroughs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line py-10 text-center text-ink-2 text-sm">
            {t.discover.noPlaythroughs}
          </div>
        ) : (
          <ul role="list" className="space-y-3">
            {playthroughs.map((pt) => {
              const statusKey = STATUS_KEY[pt.status] ?? 'active';
              const statusLabel = (t.worldDetail as unknown as Record<string, string>)[statusKey] ?? pt.status;
              const isForking = forkingPt === pt._id;
              return (
                <li
                  key={pt._id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"
                >
                  <div className="flex w-9 h-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft border border-accent/20">
                    <Play size={14} className="text-accent" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-ink text-sm font-medium truncate">{pt.name}</p>
                    <p className="text-ink-2 text-xs">
                      {t.discover.chapters.replace('{count}', String(pt.chapterCount))} · {statusLabel}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleForkPlaythrough(pt._id)}
                    loading={isForking}
                    disabled={forkingPt !== null && !isForking}
                    leftIcon={isForking ? undefined : <GitFork className="w-4 h-4" aria-hidden="true" />}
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