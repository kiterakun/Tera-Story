import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useTranslation } from '../i18n';
import { ThemeArtwork } from '../components/journal/ThemeArtwork';

/**
 * Catch-all 404 page inside the app shell. Styled as an unmapped folio in the
 * travel journal so a bad URL or stale bookmark offers a calm recovery path.
 */
export default function NotFoundPage() {
  const t = useTranslation();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-14 text-center sm:py-20 animate-fade-in">
      <ThemeArtwork
        variant="strip"
        className="mb-8 h-32 w-full rd-card sm:h-40"
      />
      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium tracking-widest text-accent tabular-nums">
        <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>404</span>
      </div>
      <h1 className="font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
        {t.notFound.title}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-2 sm:text-base">
        {t.notFound.message}
      </p>
      <Link
        to="/"
        className="mt-8 inline-flex min-h-[44px] items-center justify-center gap-2 rd-control bg-accent px-6 text-sm font-medium text-accent-ink transition-colors duration-fast ease-standard hover:bg-accent/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t.notFound.goHome}
      </Link>
    </div>
  );
}
