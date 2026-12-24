import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Plus, Search, Users } from 'lucide-react';
import { useTranslation } from '../i18n';
import { Button } from '../design-system';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getImageUrl } from '../utils/url';
import {
  listPublicWorlds,
  type DiscoverWorldSummary,
} from '../services/discoverApi';
import { BookplateFallback } from '../components/journal/BookplateFallback';

const GENRES = ['fantasy', 'sci-fi', 'wuxia', 'modern', 'custom'] as const;

/** Public browse page: search + filter shared worlds, open a folio to copy. */
export default function DiscoverPage() {
  const t = useTranslation();
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [genre, setGenre] = useState<string>('');
  const [worlds, setWorlds] = useState<DiscoverWorldSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  // Debounce the free-text query.
  useEffect(() => {
    const id = setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(false);
    listPublicWorlds({ q: debouncedQ || undefined, genre: genre || undefined })
      .then((res) => {
        if (!active) return;
        setWorlds(res.worlds);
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
  }, [debouncedQ, genre, reload]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const genreLabel = (g: string): string =>
    (t.worldTemplates.genres as Record<string, string>)[g] ?? g;

  return (
    <div className="mx-auto max-w-[1232px] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8 border-b border-line pb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {t.discover.eyebrow}
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-5xl">
          {t.discover.title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-2 sm:text-base">
          {t.discover.subtitle}
        </p>
      </header>

      {/* Search + genre filter strip */}
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search
            size={18}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2"
            aria-hidden="true"
          />
          <input
            id="discover-search"
            type="search"
            aria-label={t.discover.searchPlaceholder}
            placeholder={t.discover.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="min-h-[44px] w-full rd-control border border-line bg-surface pl-10 pr-4 py-2 text-base text-ink placeholder:text-muted transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label={t.worldList.filterLabel}>
          <GenreChip active={genre === ''} onClick={() => setGenre('')}>
            {t.discover.allGenres}
          </GenreChip>
          {GENRES.map((g) => (
            <GenreChip key={g} active={genre === g} onClick={() => setGenre(g)}>
              {genreLabel(g)}
            </GenreChip>
          ))}
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="card-grid" />
      ) : error ? (
        <div className="rd-card border border-line bg-surface p-10 text-center sm:p-14">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-danger-soft">
            <Compass size={26} className="text-danger" aria-hidden="true" />
          </div>
          <p className="mb-6 text-sm text-ink-2 sm:text-base">{t.discover.loadFailed}</p>
          <Button variant="secondary" onClick={() => setReload((v) => v + 1)}>
            {t.discover.retry}
          </Button>
        </div>
      ) : worlds.length === 0 ? (
        <div className="rd-card border border-line bg-surface p-10 text-center sm:p-14">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-surface-2">
            <Users size={26} className="text-ink-2" aria-hidden="true" />
          </div>
          <h2 className="font-display text-2xl font-medium text-ink">{t.discover.emptyTitle}</h2>
          <p className="mx-auto mt-2.5 mb-7 max-w-md text-sm leading-relaxed text-ink-2">
            {t.discover.emptyHint}
          </p>
          <Button href="/worlds/create" leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
            {t.worldList.createWorld}
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-5 flex items-center justify-between gap-4">
            <p className="text-sm text-ink-2 tabular-nums">
              {t.discover.count.replace('{count}', String(worlds.length))}
            </p>
          </div>
          <WorldGrid worlds={worlds} genreLabel={genreLabel} />
        </>
      )}
    </div>
  );
}

function GenreChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        'inline-flex min-h-[44px] items-center rounded-full border px-4 text-xs font-medium transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ' +
        (active
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-line bg-surface text-ink-2 hover:border-ink-2 hover:text-ink')
      }
    >
      {children}
    </button>
  );
}

function WorldGrid({
  worlds,
  genreLabel,
}: {
  worlds: DiscoverWorldSummary[];
  genreLabel: (g: string) => string;
}) {
  const t = useTranslation();
  return (
    <ul role="list" className="grid grid-cols-1 gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
      {worlds.map((world) => {
        const localizedGenre = genreLabel(world.genre);
        return (
          <li key={world._id}>
            <Link
              to={`/discover/worlds/${world._id}`}
              className="group flex h-full flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-bg rd-card"
            >
              <div className="rd-cover-media aspect-[2/1] w-full overflow-hidden rd-card border border-line bg-surface-2">
                {world.imageUrl ? (
                  <img
                    src={getImageUrl(world.imageUrl)}
                    alt={world.name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <BookplateFallback title={world.name} kicker={localizedGenre} />
                )}
              </div>

              <div className="mt-4 flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-display text-xl font-medium leading-snug text-ink transition-colors duration-fast group-hover:text-accent">
                    {world.name}
                  </h2>
                  <ArrowRight
                    size={18}
                    className="mt-1 shrink-0 text-ink-2 transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-accent"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-xs font-medium text-ink-2">{localizedGenre}</p>
                <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-ink-2">
                  {world.description || t.worldDetail.noDescription}
                </p>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
