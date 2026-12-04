import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { useTranslation } from '../i18n';

/**
 * Catch-all 404 page. Rendered for any unmatched route inside the app shell so
 * a bad URL / stale bookmark shows a recoverable message instead of a blank
 * <main>.
 */
export default function NotFoundPage() {
  const t = useTranslation();
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center px-4 py-24 text-center animate-fade-in">
      <Compass size={40} className="text-accent mb-5" aria-hidden="true" />
      <h1 className="text-2xl font-display text-ink mb-2">{t.notFound.title}</h1>
      <p className="text-sm text-ink-2 mb-6">{t.notFound.message}</p>
      <Link
        to="/"
        className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-accent text-accent-ink hover:bg-accent/90 text-sm font-medium transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        {t.notFound.goHome}
      </Link>
    </div>
  );
}