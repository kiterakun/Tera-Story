import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Globe, Plus } from 'lucide-react';
import { useWorldStore } from '../stores/worldStore';
import { useTranslation } from '../i18n';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { getImageUrl } from '../utils/url';
import { Button } from '../design-system';
import { HubDailyStrip } from '../components/daily/HubDailyStrip';
import { WorldsHeroArt } from '../components/worlds/WorldsHeroArt';
import { BookplateFallback } from '../components/journal/BookplateFallback';
import '../components/worlds/worlds-hero.css';

function WorldCover({
  imageUrl,
  title,
  genreLabel,
}: {
  imageUrl?: string;
  title: string;
  genreLabel: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imageUrl || imgFailed) {
    return <BookplateFallback title={title} kicker={genreLabel} />;
  }

  return (
    <img
      src={getImageUrl(imageUrl)}
      alt={title}
      className="rb-cover-img"
      loading="lazy"
      onError={() => setImgFailed(true)}
    />
  );
}

export default function WorldListPage() {
  const t = useTranslation();
  const { worlds, isLoading, fetchWorlds } = useWorldStore();
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWorlds().catch(() => {
      if (active) setLoadError(true);
    });
    return () => {
      active = false;
    };
  }, [fetchWorlds]);

  const translateGenre = (genre: string): string => {
    const map = t.worldTemplates.genres as Record<string, string>;
    return map[genre] ?? genre;
  };

  return (
    <div className="pb-16">
      {/* Illustrated per-theme hero */}
      <section className="rb-hero">
        <WorldsHeroArt />
        <div className="rb-wrap">
          <div className="rb-hero-intro">
            <h1 className="rb-hero-title">{t.worldList.title}</h1>
            <p className="rb-hero-lead">{t.worldList.subtitle}</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                to="/worlds/create"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[var(--radius,var(--radius-md))] bg-accent text-accent-ink font-semibold text-sm hover:bg-accent/90 active:translate-y-px transition-all duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                {t.worldList.createWorld}
              </Link>
              <Link
                to="/worlds/templates"
                className="inline-flex items-center gap-2 min-h-[44px] px-1 text-sm font-semibold text-accent hover:underline underline-offset-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                {t.worldList.browseTemplates}
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="rb-wrap">
        {/* Compact 3-action daily / progression / quests strip */}
        <HubDailyStrip />

        {/* Library section header */}
        <div className="flex items-baseline justify-between gap-4 mt-9 mb-5">
          <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-ink">
            {t.worldList.libraryHeading}
          </h2>
          <span className="text-sm text-ink-2 tabular-nums">
            {t.worldList.count.replace('{count}', String(worlds.length))}
          </span>
        </div>

        {/* World shelf / states */}
        {isLoading && worlds.length === 0 ? (
          <LoadingSkeleton variant="card-grid" />
        ) : loadError && worlds.length === 0 ? (
          <div className="rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface p-10 sm:p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-danger-soft flex items-center justify-center mx-auto mb-5">
              <Globe size={26} className="text-danger" aria-hidden="true" />
            </div>
            <h3 className="text-2xl font-display text-ink mb-3">{t.worldList.loadFailedTitle}</h3>
            <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">
              {t.worldList.loadFailedDesc}
            </p>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                setLoadError(false);
                fetchWorlds().catch(() => setLoadError(true));
              }}
            >
              {t.worldList.retry}
            </Button>
          </div>
        ) : worlds.length === 0 ? (
          <div className="rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface p-10 sm:p-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line flex items-center justify-center mx-auto mb-5">
              <Globe size={26} className="text-accent" aria-hidden="true" />
            </div>
            <h3 className="text-2xl font-display text-ink mb-3">{t.worldList.noWorldsTitle}</h3>
            <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">
              {t.worldList.noWorldsDesc}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link
                to="/worlds/create"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[var(--radius,var(--radius-md))] bg-accent text-accent-ink font-semibold text-sm hover:bg-accent/90 transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                {t.worldList.startFromScratch}
              </Link>
              <Link
                to="/worlds/templates"
                className="inline-flex items-center gap-2 min-h-[44px] px-3 text-sm font-semibold text-accent hover:underline underline-offset-4"
              >
                {t.worldList.viewAllTemplates}
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <ul
            role="list"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-9"
          >
            {worlds.map((world) => {
              const genreLabel = translateGenre(world.genre);
              return (
                <li key={world._id}>
                  <Link
                    to={`/worlds/${world._id}`}
                    className="group block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-bg rounded-[var(--radius-card,var(--radius-md))]"
                  >
                    <div className="rb-cover-frame mb-4">
                      <WorldCover
                        imageUrl={world.imageUrl}
                        title={world.name}
                        genreLabel={genreLabel}
                      />
                    </div>
                    <h3 className="flex items-center justify-between gap-3 font-display text-xl sm:text-[1.35rem] font-medium leading-snug text-ink group-hover:text-accent transition-colors">
                      <span className="min-w-0 truncate">{world.name}</span>
                      <ArrowRight
                        className="w-4 h-4 shrink-0 text-ink-2 group-hover:text-accent group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                      />
                    </h3>
                    <p className="mt-1 text-sm text-ink-2 tabular-nums">
                      {genreLabel} · {world.resourceTemplates?.length || 0} {t.worldList.resources}
                    </p>
                    <p className="mt-2.5 text-[0.95rem] leading-relaxed text-ink-2 line-clamp-3">
                      {world.description || t.worldDetail.noDescription}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
