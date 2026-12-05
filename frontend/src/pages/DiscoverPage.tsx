import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Search, Plus, Users } from 'lucide-react';
import { useTranslation } from '../i18n';
import { Badge, Button } from '../design-system';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getImageUrl } from '../utils/url';
import {
  listPublicWorlds,
  type DiscoverWorldSummary,
} from '../services/discoverApi';

const GENRES = ['fantasy', 'sci-fi', 'wuxia', 'modern', 'custom'] as const;

/** Public browse page: search + filter shared worlds, click into one. */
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
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12">
      <header className="mb-8">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
          {t.discover.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display text-ink mt-1 flex items-center gap-3">
          <Compass size={30} className="text-accent shrink-0" aria-hidden="true" />
          {t.discover.title}
        </h1>
        <p className="text-ink-2 text-sm mt-1 max-w-2xl leading-relaxed">{t.discover.subtitle}</p>
      </header>

      <div className="mb-6 space-y-3">
        <div className="relative">
          <Search
            size={18}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-2"
            aria-hidden="true"
          />
          <input
            id="discover-search"
            type="search"
            aria-label={t.discover.searchPlaceholder}
            placeholder={t.discover.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-line bg-bg pl-9 pr-3 py-2 text-sm text-ink placeholder:text-muted transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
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
        <div className="rounded-3xl border border-line bg-surface p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-danger-soft flex items-center justify-center mx-auto mb-5">
            <Compass size={28} className="text-danger" aria-hidden="true" />
          </div>
          <p className="text-ink-2 mb-6 text-sm">{t.discover.loadFailed}</p>
          <Button variant="secondary" onClick={() => setReload((v) => v + 1)}>
            {t.discover.retry}
          </Button>
        </div>
      ) : worlds.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-5">
            <Users size={28} className="text-ink-2" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-display text-ink mb-3">{t.discover.emptyTitle}</h2>
          <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">{t.discover.emptyHint}</p>
          <Button href="/worlds/create" leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}>
            {t.worldList.createWorld}
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-ink-2 tabular-nums mb-5">
            {t.discover.count.replace('{count}', String(worlds.length))}
          </p>
          <WorldGrid worlds={worlds} />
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
        'min-h-[36px] rounded-full border px-3.5 text-xs font-medium transition-colors duration-fast ease-standard ' +
        (active
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-line bg-surface text-ink-2 hover:border-ink-2')
      }
    >
      {children}
    </button>
  );
}

function WorldGrid({ worlds }: { worlds: DiscoverWorldSummary[] }) {
  const t = useTranslation();
  return (
    <ul role="list" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {worlds.map((world) => (
        <li key={world._id}>
          <Link
            to={`/discover/worlds/${world._id}`}
            className="group block h-full rounded-2xl border border-line bg-surface overflow-hidden hover:border-accent/40 transition-colors duration-fast ease-standard"
          >
            <div className="w-full h-32 bg-surface-2">
              {world.imageUrl ? (
                <img
                  src={getImageUrl(world.imageUrl)}
                  alt={world.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Compass size={22} className="text-accent" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="p-5">
              <div className="flex justify-between items-start gap-2 mb-3">
                <h2 className="text-lg font-display text-ink group-hover:text-accent transition-colors">
                  {world.name}
                </h2>
                <span className="shrink-0">
                  <Badge size="sm" shape="square">
                    {world.genre}
                  </Badge>
                </span>
              </div>
              <p className="text-ink-2 mb-4 line-clamp-3 text-sm leading-relaxed">
                {world.description || t.worldDetail.noDescription}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}