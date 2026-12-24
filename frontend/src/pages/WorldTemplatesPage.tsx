import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, Wand2 } from 'lucide-react';
import { useTranslation } from '../i18n';
import * as worldApi from '../services/worldApi';
import type { WorldTemplateSummary } from '../services/worldApi';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Button } from '../design-system';
import { BookplateFallback } from '../components/journal/BookplateFallback';
import '../components/worlds/worlds-hero.css';

type GenreFilter = 'all' | 'fantasy' | 'sci-fi' | 'wuxia' | 'modern' | 'custom';
const FILTERS: GenreFilter[] = ['all', 'fantasy', 'sci-fi', 'wuxia', 'modern', 'custom'];

export default function WorldTemplatesPage() {
  const t = useTranslation();

  const [templates, setTemplates] = useState<WorldTemplateSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<GenreFilter>('all');

  useEffect(() => {
    let active = true;
    /* eslint-disable react-hooks/set-state-in-effect -- show the loading state
       while the template list fetches; the async work is in .then/.finally. */
    setIsLoading(true);
    worldApi
      .listTemplates()
      .then((list) => {
        if (!active) return;
        setTemplates(list);
        setLoadError(false);
      })
      .catch(() => {
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const visible = useMemo(
    () => (filter === 'all' ? templates : templates.filter((tpl) => tpl.genre === filter)),
    [templates, filter],
  );

  const metaLine = (tpl: WorldTemplateSummary) =>
    t.worldTemplates.meta
      .replace('{resources}', String(tpl.resourceCount))
      .replace('{specialItems}', String(tpl.specialItemCount))
      .replace('{organizations}', String(tpl.organizationCount));

  return (
    <div className="rb-wrap py-8 sm:py-12">
      <header className="mb-8 border-b border-line pb-6">
        <Link
          to="/worlds"
          className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast ease-standard mb-2"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {t.worldTemplates.backToWorlds}
        </Link>
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
          {t.worldTemplates.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-ink mt-1">
          {t.worldTemplates.title}
        </h1>
        <p className="text-ink-2 text-base mt-2 max-w-2xl leading-relaxed">
          {t.worldTemplates.subtitle}
        </p>
      </header>

      {/* Genre filter bar + count */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-7">
        <div
          role="group"
          aria-label={t.worldList.filterLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={
                'min-h-[44px] px-3.5 rounded-[var(--radius,var(--radius-md))] text-sm font-medium transition-colors duration-fast ease-standard border ' +
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ' +
                (filter === key
                  ? 'bg-accent text-accent-ink border-accent'
                  : 'bg-surface text-ink-2 border-line hover:text-ink hover:border-ink-2')
              }
            >
              {t.worldTemplates.genres[key]}
            </button>
          ))}
        </div>

        <p className="text-sm text-ink-2 tabular-nums">
          {t.worldTemplates.count.replace('{count}', String(visible.length))}
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="card-grid" />
      ) : loadError ? (
        <div className="rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface p-10 sm:p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-danger-soft flex items-center justify-center mx-auto mb-5">
            <Wand2 size={26} className="text-danger" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-display text-ink mb-3">{t.worldTemplates.loadFailedTitle}</h2>
          <p className="text-ink-2 mb-8 max-w-md mx-auto text-sm leading-relaxed">
            {t.worldTemplates.loadFailedDesc}
          </p>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              setIsLoading(true);
              setLoadError(false);
              worldApi
                .listTemplates()
                .then(setTemplates)
                .catch(() => setLoadError(true))
                .finally(() => setIsLoading(false));
            }}
          >
            {t.worldTemplates.retry}
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface p-10 sm:p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line flex items-center justify-center mx-auto mb-5">
            <Wand2 size={24} className="text-accent" aria-hidden="true" />
          </div>
          <p className="text-ink text-lg font-display mb-2">{t.worldTemplates.empty}</p>
          <p className="text-ink-2 text-sm max-w-md mx-auto mb-7 leading-relaxed">
            {t.worldList.noWorldsDesc}
          </p>
          <Link
            to="/worlds/create"
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-[var(--radius,var(--radius-md))] bg-accent text-accent-ink font-semibold text-sm hover:bg-accent/90 transition-colors"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            {t.worldTemplates.createWorld}
          </Link>
        </div>
      ) : (
        <ul
          role="list"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-9"
        >
          {visible.map((tpl) => {
            const genreLabel = t.worldTemplates.genres[tpl.genre] ?? tpl.genre;
            return (
              <li key={tpl.id}>
                <Link
                  to={`/worlds/templates/${tpl.id}`}
                  className="group flex flex-col h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-bg rounded-[var(--radius-card,var(--radius-md))]"
                >
                  <div className="rb-cover-frame mb-4">
                    <BookplateFallback title={tpl.name} kicker={genreLabel} />
                  </div>
                  <h2 className="flex items-center justify-between gap-3 font-display text-xl font-medium leading-snug text-ink group-hover:text-accent transition-colors">
                    <span className="min-w-0 truncate">{tpl.name}</span>
                    <ArrowRight
                      className="w-4 h-4 shrink-0 text-ink-2 group-hover:text-accent group-hover:translate-x-0.5 transition-all"
                      aria-hidden="true"
                    />
                  </h2>
                  <p className="mt-1 text-xs text-ink-2 tabular-nums">
                    {genreLabel} · {metaLine(tpl)}
                  </p>
                  <p className="mt-2.5 text-sm text-ink-2 leading-relaxed line-clamp-3">
                    {tpl.description}
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-accent group-hover:underline underline-offset-4">
                    {t.worldTemplates.viewDetails}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
