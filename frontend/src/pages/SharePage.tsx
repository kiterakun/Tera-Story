import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookOpen, MapPin, Clock } from 'lucide-react';
import { Button, Card, Spinner } from '../design-system';
import { fetchSharedSnapshot, type SharedSnapshot } from '../services/shareApi';
import { useLanguage, useTranslation } from '../i18n';

interface FrameProps {
  children: ReactNode;
  action?: ReactNode;
  skipLabel: string;
}

function PublicFrame({ children, action, skipLabel }: FrameProps) {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">{skipLabel}</a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/" className="font-display text-xl font-semibold text-ink">Tera·Story</Link>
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
        <main id="content" className="mx-auto flex min-h-[70vh] max-w-5xl items-center justify-center p-6">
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
        <main id="content" className="mx-auto flex min-h-[70vh] max-w-5xl items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
            <p role="alert" className="mt-2 text-sm text-ink-2">{error === 'invalid' ? t.sharePage.invalidLink : t.sharePage.expiredHint}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {token && error !== 'invalid' && (
                <button type="button" onClick={() => setAttempt((value) => value + 1)} className="inline-flex min-h-[44px] items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent/90">{t.sharePage.retry}</button>
              )}
              <Link to="/" className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-2">{t.sharePage.backHome}</Link>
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
    <PublicFrame skipLabel={t.sharePage.skip} action={<Button variant="secondary" size="sm" href="/worlds/create">{t.sharePage.createWorld}</Button>}>
      <main id="content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">{t.sharePage.badge}</span>
            <span className="text-xs text-ink-2">{t.sharePage.readOnly}</span>
          </div>
          <p className="mt-3 text-sm text-ink-2">{t.sharePage.publicFor}</p>
          <p className="mt-1 text-xs text-ink-2">{t.sharePage.privacyNote}</p>
        </div>

        <header className="mb-8">
          <p className="text-sm text-ink-2">{snapshot.worldName} · {statusLabel}</p>
          <h1 className="mt-2 break-words font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{snapshot.name}</h1>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1.5"><BookOpen className="h-4 w-4 text-accent" aria-hidden="true" />{t.sharePage.chapterCount.replace('{count}', String(chapters.length))}</span>
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-accent" aria-hidden="true" />{t.sharePage.world}: {snapshot.worldName}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-accent" aria-hidden="true" />{t.sharePage.expiresOn.replace('{date}', formatDate(snapshot.expiresAt))}</span>
            {ownerName && <span>{ownerName}</span>}
          </div>
        </header>

        {chapters.length === 0 ? (
          <Card variant="panel" className="py-16 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
            <h2 className="mt-4 font-display text-xl text-ink">{t.sharePage.emptyTitle}</h2>
            <p className="mt-2 text-sm text-ink-2">{t.sharePage.emptyHint}</p>
          </Card>
        ) : (
          <>
            <nav aria-label={t.sharePage.contents} className="mb-8 rounded-xl border border-line bg-surface p-5">
              <h2 className="mb-3 font-display text-lg text-ink">{t.sharePage.contents}</h2>
              <ol className="grid gap-2 sm:grid-cols-2">
                {chapters.map((chapter) => (
                  <li key={chapter.index}>
                    <a href={`#chapter-${chapter.index}`} className="inline-flex min-h-[44px] items-center text-sm text-accent hover:underline">
                      {chapter.title || t.sharePage.chapter.replace('{count}', String(chapter.index + 1))}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="space-y-6">
              {chapters.map((chapter) => (
                <article key={chapter.index} id={`chapter-${chapter.index}`} tabIndex={-1} className="scroll-mt-6 rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-8">
                  <h2 className="mb-4 font-display text-2xl text-ink">{chapter.title || t.sharePage.chapter.replace('{count}', String(chapter.index + 1))}</h2>
                  <div className="prose-read max-w-[68ch] whitespace-pre-wrap break-words text-narration">{chapter.content}</div>
                </article>
              ))}
            </div>
          </>
        )}

        <section className="mt-10 flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl text-ink">{t.sharePage.createTitle}</h2>
            <p className="mt-1 text-sm text-ink-2">{t.sharePage.createHint}</p>
          </div>
          <Button variant="primary" size="md" href="/worlds/create">{t.sharePage.createWorld}</Button>
        </section>
      </main>
    </PublicFrame>
  );
}
