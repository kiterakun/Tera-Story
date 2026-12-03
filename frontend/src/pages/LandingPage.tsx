import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Activity,
  GitBranch,
  Image as ImageIcon,
  Map,
  Users,
  Clock,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { Button } from '../design-system';
import logo from '../assets/logo.png';

const FEATURE_ICONS = [Map, Clock, GitBranch, ImageIcon, Activity, Users] as const;

export default function LandingPage() {
  const t = useTranslation() as unknown as Record<string, unknown>;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const l = t;
  const nav = (l.nav || {}) as Record<string, string>;
  const hero = (l.hero || {}) as Record<string, string>;
  const featuresSec = (l.features || {}) as Record<string, unknown>;
  const featureItems = (featuresSec.items || []) as Array<Record<string, string>>;
  const faqSec = (l.faq || {}) as Record<string, unknown>;
  const faqs = (faqSec.questions || []) as Array<Record<string, string>>;
  const cta = (l.cta || {}) as Record<string, string>;
  const footer = (l.footer || {}) as Record<string, unknown>;
  const footerLinks = (footer.links || {}) as Record<string, string>;

  const primaryHref = isAuthenticated ? '/worlds' : '/register';
  const primaryLabel = isAuthenticated ? nav.enterWorlds : nav.getStarted;

  const howSteps = (l.how || {}) as Record<string, unknown>;
  const howStepsList = (howSteps.items || []) as Array<Record<string, string>>;
  const moment = (l.moment || {}) as Record<string, string>;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">{(t.skipToContent as string | undefined) ?? 'Skip to content'}</a>

      <header className="border-b border-line bg-surface">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6" aria-label={nav.ariaLabel ?? 'Landing navigation'}>
          <Link to="/" className="flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg">
            <img src={logo} alt="Tera-Story" className="h-9 w-9 rounded-lg" />
            <span className="font-display text-xl text-ink">Tera·Story</span>
          </Link>
          <div className="hidden items-center gap-6 text-sm text-ink-2 md:flex">
            <a href="#how" className="hover:text-accent transition-colors">{nav.how ?? 'How it works'}</a>
            <a href="#features" className="hover:text-accent transition-colors">{nav.features}</a>
          </div>
          <div className="flex items-center gap-3">
            {!isAuthenticated && (
              <Link to="/login" className="hidden sm:inline-flex text-sm font-medium text-ink-2 hover:text-ink">{nav.login}</Link>
            )}
            <Button href={primaryHref} variant="primary" size="sm">{primaryLabel}</Button>
          </div>
        </nav>
      </header>

      <main id="content">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24" aria-labelledby="hero-h">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{hero.eyebrow ?? 'Tera-Story · Interactive storytelling'}</p>
              <h1 id="hero-h" className="mt-3 font-display text-4xl text-ink sm:text-5xl">{hero.title}</h1>
              <p className="mt-5 text-lg leading-8 text-ink-2">{hero.subtitle}</p>
              <p className="mt-3 text-sm text-ink-2">{hero.fact}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button href={primaryHref} variant="primary" size="lg" rightIcon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}>{primaryLabel}</Button>
                <Button href="#how" variant="secondary" size="lg">{hero.ctaSecondary}</Button>
              </div>
            </div>

            {/* App frame preview (static, decorative) */}
            <div className="rounded-2xl border border-line bg-surface overflow-hidden" role="img" aria-label={hero.frameLabel ?? 'Tera-Story reader preview'}>
              <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-line" />
                <span className="h-2.5 w-2.5 rounded-full bg-line" />
                <span className="h-2.5 w-2.5 rounded-full bg-line" />
                <span className="ml-2 text-[10px] text-ink-2 truncate">{hero.frameUrl ?? 'terastory.app / play'}</span>
              </div>
              <div className="grid grid-cols-[auto_1fr] gap-0">
                <aside className="border-r border-line p-3 space-y-2 hidden sm:block">
                  <p className="text-[10px] uppercase tracking-wider text-ink-2">{hero.frameChapters ?? 'Chapters'}</p>
                  {[hero.frameCh1, hero.frameCh2, hero.frameCh3].map((c, i) => (
                    <div key={i} className={`text-xs px-2 py-1 rounded ${i === 2 ? 'bg-accent-soft text-accent' : 'text-ink-2'}`}>{c}</div>
                  ))}
                </aside>
                <div className="p-4 space-y-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-2">{hero.frameProseLabel ?? 'Chapter'}</p>
                  <p className="font-read text-sm leading-7 text-ink">{hero.frameProse}</p>
                  <div className="space-y-2">
                    <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink">{hero.frameChoice1}</div>
                    <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink">{hero.frameChoice2}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="border-t border-line bg-surface-2/40 py-16" aria-labelledby="how-h">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="how-h" className="font-display text-3xl text-ink">{(howSteps.title as string | undefined) ?? 'How it works'}</h2>
            <p className="mt-2 text-ink-2">{(howSteps.subtitle as string | undefined)}</p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {howStepsList.map((step, i) => (
                <article key={i} className="rounded-2xl border border-line bg-surface p-5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-sm font-bold text-accent">{i + 1}</span>
                  <h3 className="mt-3 font-display text-lg text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-ink-2">{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-16" aria-labelledby="feat-h">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="feat-h" className="font-display text-3xl text-ink">{featuresSec.title as string}</h2>
            <p className="mt-2 text-ink-2">{featuresSec.subtitle as string}</p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featureItems.map((item, i) => {
                const Icon = FEATURE_ICONS[i];
                if (!Icon) return null;
                return (
                  <article key={i} className="rounded-2xl border border-line bg-surface p-5">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-3 font-display text-lg text-ink">{item.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-ink-2">{item.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Moment — decorative SVG */}
        <section className="border-t border-line bg-surface-2/40 py-16" aria-labelledby="moment-h">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h2 id="moment-h" className="font-display text-3xl text-ink">{(moment.title as string | undefined) ?? 'Traces of choice'}</h2>
            <p className="mt-3 font-read text-xl text-ink italic">{(moment.quote as string | undefined)}</p>
            <svg viewBox="0 0 900 120" fill="none" aria-hidden="true" className="mt-8 w-full" style={{ height: 120 }}>
              <path d="M20 90 C 180 90, 220 20, 380 20 S 600 90, 880 90" stroke="var(--line)" strokeWidth={2} strokeDasharray="6 8" />
              <path d="M20 90 C 180 90, 220 20, 380 20 S 520 60, 640 60" stroke="var(--accent)" strokeWidth={3} />
              <circle cx="380" cy="20" r="7" fill="var(--accent)" />
              <circle cx="640" cy="60" r="5" fill="var(--accent)" />
              <circle cx="180" cy="90" r="5" fill="var(--line)" />
              <circle cx="880" cy="90" r="5" fill="var(--line)" />
            </svg>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-16" aria-labelledby="faq-h">
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <h2 id="faq-h" className="font-display text-3xl text-ink text-center">{faqSec.title as string}</h2>
            <div className="mt-8 space-y-3">
              {faqs.map((faq) => (
                <details key={faq.question} className="rounded-2xl border border-line bg-surface p-5">
                  <summary className="cursor-pointer list-none font-display text-lg text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">{faq.question}</summary>
                  <p className="mt-3 leading-7 text-ink-2">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="border-t border-line bg-surface-2/40 py-16">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h2 className="font-display text-3xl text-ink">{cta.title}</h2>
            <p className="mt-3 text-lg text-ink-2">{cta.description}</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button href={primaryHref} variant="primary" size="lg" rightIcon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}>{primaryLabel}</Button>
              {!isAuthenticated && (
                <Button href="/login" variant="secondary" size="lg">{cta.login}</Button>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-ink-2 sm:flex-row px-4 sm:px-6">
          <p>{footer.copyright as string}</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-accent">{footerLinks.login}</Link>
            <Link to="/register" className="hover:text-accent">{footerLinks.register}</Link>
            <Link to="/worlds" className="hover:text-accent">{footerLinks.worlds}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}