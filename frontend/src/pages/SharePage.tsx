import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, BookOpen, Clock, MapPin, ShieldCheck, UserRound } from 'lucide-react';
import { Button, Card, Spinner } from '../design-system';
import { fetchSharedSnapshot, type SharedSnapshot } from '../services/shareApi';
import { useLanguage, useTranslation } from '../i18n';
import { BookBrand } from '../components/journal/BookBrand';
import { ThemeArtwork } from '../components/journal/ThemeArtwork';

interface FrameProps {
  children: ReactNode;
  action?: ReactNode;
  skipLabel: string;
}

function PublicFrame({ children, action, skipLabel }: FrameProps) {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-ink"
      >
        {skipLabel}
      </a>
      <header className="border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-[780px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <BookBrand />
          {action}
        </div>
      </header>
      {children}
    </div>
  );
}

/** Public /share/:token snapshot. No auth shell, no editable story controls. */
export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const t = useTranslation();
  const language = useLanguage();
  const [snapshot, setSnapshot] = useState<SharedSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<'load' | 'invalid' | null>(null);
  const [attempt, setAttempt] = useState(0);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    document.title = `${t.sharePage.badge} — Tera-Story`;
    if (!token) {
      setLoading(false);
      setError('invalid');
      return;
    }
    // Set loading state synchronously to avoid error flash before spinner
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const loadTimer = setTimeout(() => {
      if (controller.signal.aborted) return;
      fetchSharedSnapshot(token, controller.signal)
        .then((data) => {
          if (controller.signal.aborted) return;
          setSnapshot(data);
          setLoading(false);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setLoading(false);
          setError('load');
        });
    }, 0);
    return () => {
      clearTimeout(loadTimer);
      controller.abort();
    };
  }, [token, attempt, t.sharePage.badge]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const dateLocale = language === 'vi' ? 'vi-VN' : 'en-US';
  const formatDate = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString(dateLocale);
  };

  if (loading) {
    return (
      <PublicFrame skipLabel={t.sharePage.skip}>
        <main id="content" className="mx-auto flex min-h-[70vh] max-w-[780px] items-center justify-center p-6">
          <div className="text-center" role="status" aria-live="polite">
            <Spinner size="lg" className="mx-auto text-accent" label="" />
            <p className="mt-4 text-sm text-ink-2">{t.sharePage.loading}</p>
          </div>
        </main>
      </PublicFrame>
    );
  }

  if (error || !snapshot) {
    const title = error === 'invalid' ? t.sharePage.invalidLink : t.sharePage.unavailableTitle;
    return (
      <PublicFrame skipLabel={t.sharePage.skip}>
        <main id="content" className="mx-auto flex min-h-[70vh] max-w-[780px] items-center justify-center p-6">
          <div className="w-full max-w-md rd-card border border-line bg-surface p-8 text-center shadow-sm">
            <BookOpen className="mx-auto mb-4 h-9 w-9 text-accent" aria-hidden="true" />
            <h1 className="font-display text-2xl font-medium text-ink">{title}</h1>
            <p role="alert" className="mt-2.5 text-sm leading-relaxed text-ink-2">
              {error === 'invalid' ? t.sharePage.invalidLink : t.sharePage.expiredHint}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {token && error !== 'invalid' && (
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  className="inline-flex min-h-[44px] items-center rd-control bg-accent px-5 text-sm font-medium text-accent-ink transition-colors duration-fast ease-standard hover:bg-accent/90"
                >
                  {t.sharePage.retry}
                </button>
              )}
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center rd-control border border-line bg-surface px-5 text-sm font-medium text-ink transition-colors duration-fast ease-standard hover:bg-surface-2"
              >
                {t.sharePage.backHome}
              </Link>
            </div>
          </div>
        </main>
      </PublicFrame>
    );
  }

  const chapters = snapshot.chapters ?? [];
  const ownerName = snapshot.owner?.displayName;
  const statusLabel = t.sharePage.status[snapshot.status] ?? snapshot.status;

  return (
    <PublicFrame
      skipLabel={t.sharePage.skip}
      action={
        <Button variant="secondary" size="sm" href="/worlds/create" className="rd-control">
          {t.sharePage.createWorld}
        </Button>
      }
    >
      <main id="content" className="mx-auto max-w-[740px] px-4 py-8 sm:px-6 sm:py-12">
        {/* Subtle illustrated folio header */}
        <ThemeArtwork
          variant="strip"
          className="mb-8 h-32 w-full rd-card sm:h-44"
        />

        {/* Title folio & metadata */}
        <header className="mb-8 border-b border-line pb-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium uppercase tracking-widest text-accent">
            <span>{snapshot.worldName}</span>
            <span aria-hidden="true" className="text-line">·</span>
            <span className="text-ink-2">{statusLabel}</span>
          </div>
          <h1 className="mt-3 break-words font-display text-3xl font-medium leading-tight tracking-tight text-ink sm:text-5xl">
            {snapshot.name}
          </h1>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-accent" aria-hidden="true" />
              {t.sharePage.chapterCount.replace('{count}', String(chapters.length))}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
              {t.sharePage.world}: {snapshot.worldName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
              {t.sharePage.expiresOn.replace('{date}', formatDate(snapshot.expiresAt))}
            </span>
            {ownerName && (
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="h-4 w-4 text-accent" aria-hidden="true" />
                {ownerName}
              </span>
            )}
          </div>

          {/* Restrained read-only & privacy notice */}
          <div className="mt-6 rd-card border border-line bg-surface-2/60 px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {t.sharePage.badge}
              </span>
              <span className="text-xs text-ink-2">{t.sharePage.readOnly}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-2">{t.sharePage.publicFor}</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-2">{t.sharePage.privacyNote}</p>
          </div>
        </header>

        {chapters.length === 0 ? (
          <Card variant="quiet" className="rd-card py-16 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
            <h2 className="mt-4 font-display text-xl text-ink">{t.sharePage.emptyTitle}</h2>
            <p className="mt-2 text-sm text-ink-2">{t.sharePage.emptyHint}</p>
          </Card>
        ) : (
          <>
            {/* Book-style chapter index */}
            <nav aria-label={t.sharePage.contents} className="mb-10 rd-card border border-line bg-surface p-5 sm:p-6">
              <h2 className="mb-3 font-display text-lg font-medium text-ink">{t.sharePage.contents}</h2>
              <ol className="divide-y divide-line">
                {chapters.map((chapter) => (
                  <li key={chapter.index}>
                    <a
                      href={`#chapter-${chapter.index}`}
                      className="group flex min-h-[44px] items-center justify-between gap-3 py-2 text-sm text-ink transition-colors duration-fast ease-standard hover:text-accent"
                    >
                      <span className="flex items-baseline gap-3 min-w-0">
                        <span className="text-xs font-medium text-ink-2 tabular-nums">
                          {String(chapter.index + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate group-hover:underline underline-offset-4">
                          {chapter.title || t.sharePage.chapter.replace('{count}', String(chapter.index + 1))}
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-2 transition-transform duration-fast group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            {/* Long-form reader prose folios */}
            <div className="space-y-12">
              {chapters.map((chapter) => (
                <article
                  key={chapter.index}
                  id={`chapter-${chapter.index}`}
                  tabIndex={-1}
                  className="scroll-mt-8 border-t border-line pt-8 first:border-t-0 first:pt-0 sm:pt-10"
                >
                  <p className="mb-2 text-xs font-medium uppercase tracking-widest text-ink-2 tabular-nums">
                    {t.sharePage.chapter.replace('{count}', String(chapter.index + 1))}
                  </p>
                  <h2 className="mb-6 font-display text-2xl font-medium tracking-tight text-ink sm:text-3xl">
                    {chapter.title || t.sharePage.chapter.replace('{count}', String(chapter.index + 1))}
                  </h2>
                  <div className="prose-read rd-dropcap max-w-[68ch] whitespace-pre-wrap break-words text-narration">
                    {chapter.content}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {/* Closing invitation */}
        <section className="mt-14 flex flex-col gap-5 rd-card border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="max-w-md">
            <h2 className="font-display text-2xl font-medium text-ink">{t.sharePage.createTitle}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{t.sharePage.createHint}</p>
          </div>
          <Button
            variant="primary"
            size="md"
            href="/worlds/create"
            className="shrink-0 rd-control"
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
          >
            {t.sharePage.createWorld}
          </Button>
        </section>
      </main>
    </PublicFrame>
  );
}
