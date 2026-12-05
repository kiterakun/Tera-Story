import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Activity,
  GitBranch,
  Image as ImageIcon,
  Map,
  Users,
  Clock,
  ChevronDown,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { Button } from '../design-system';
import { ScrollReveal } from '../components/landing/ScrollReveal';
import { AgentPipeline } from '../components/landing/AgentPipeline';
import logo from '../assets/logo.png';

const FEATURE_ICONS = [Map, Clock, GitBranch, ImageIcon, Activity, Users] as const;

export default function LandingPage() {
  const t = useTranslation();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const primaryHref = isAuthenticated ? '/worlds' : '/register';
  const primaryLabel = isAuthenticated ? t.nav.enterWorlds : t.nav.getStarted;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">{t.skipToContent}</a>

      <header className="border-b border-line bg-surface">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6" aria-label={t.nav.ariaLabel}>
          <Link to="/" className="flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg">
            <img src={logo} alt="Tera-Story" className="h-9 w-9 rounded-lg" />
            <span className="font-display text-xl text-ink">Tera·Story</span>
          </Link>
          <div className="hidden items-center gap-6 text-sm text-ink-2 md:flex">
            <a href="#how" className="hover:text-accent transition-colors">{t.nav.how}</a>
            <a href="#features" className="hover:text-accent transition-colors">{t.nav.features}</a>
          </div>
          <div className="flex items-center gap-3">
            {!isAuthenticated && (
              <Link to="/login" className="hidden sm:inline-flex text-sm font-medium text-ink-2 hover:text-ink">{t.nav.login}</Link>
            )}
            <Button href={primaryHref} variant="primary" size="sm">{primaryLabel}</Button>
          </div>
        </nav>
      </header>

      <main id="content">
        {/* Hero — editorial collage (21st hero-04 structure, adapted to the
            app's own fonts and theme tokens; no extra dependencies). */}
        <section className="relative isolate mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24" aria-labelledby="hero-h">
          {/* Soft material wash behind the headline, never a hard gradient. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px] bg-gradient-to-br from-accent-soft via-surface to-highlight-soft" />
          <div className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div>
              <p className="inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                <span aria-hidden="true" className="h-px w-8 bg-accent" />
                {t.hero.eyebrow}
              </p>
              <h1 id="hero-h" className="mt-4 font-display text-4xl leading-[1.1] text-ink sm:text-5xl lg:text-[3.25rem]">{t.hero.title}</h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-ink-2">{t.hero.subtitle}</p>
              <p className="mt-3 text-sm text-ink-2">{t.hero.fact}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button href={primaryHref} variant="primary" size="lg" rightIcon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}>{primaryLabel}</Button>
                <Button href="#how" variant="secondary" size="lg">{t.hero.ctaSecondary}</Button>
              </div>
            </div>

            {/* Layered story preview — a real app surface plus a floating
                chapter note, so the hero feels like a product, not a mockup. */}
            <div role="img" aria-label={t.hero.frameLabel} className="relative mx-auto w-full max-w-lg pb-10 pr-6 sm:pr-10">
              <div aria-hidden="true" className="absolute -left-6 -top-6 h-44 w-44 rounded-full bg-accent-soft/70 blur-3xl" />
              <div className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-2)] transition-transform duration-base ease-standard hover:-translate-y-1">
                <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-line" />
                  <span className="h-2.5 w-2.5 rounded-full bg-line" />
                  <span className="h-2.5 w-2.5 rounded-full bg-line" />
                  <span className="ml-2 truncate text-[10px] text-ink-2">{t.hero.frameUrl}</span>
                </div>
                <div className="p-5">
                  <p className="text-[10px] uppercase tracking-wider text-ink-2">{t.hero.frameProseLabel}</p>
                  <p className="mt-2 font-read text-base leading-8 text-ink">{t.hero.frameProse}</p>
                  <div className="mt-5 space-y-2">
                    <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink transition-colors duration-fast hover:border-accent/40">{t.hero.frameChoice1}</div>
                    <div className="rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink transition-colors duration-fast hover:border-accent/40">{t.hero.frameChoice2}</div>
                  </div>
                </div>
              </div>
              {/* Floating chapter note */}
              <div className="absolute -bottom-2 right-0 w-56 rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow-1)] transition-transform duration-base ease-standard hover:-translate-y-1 sm:w-64">
                <p className="text-[10px] uppercase tracking-wider text-ink-2">{t.hero.frameChapters}</p>
                <div className="mt-2 space-y-1.5">
                  {[t.hero.frameCh1, t.hero.frameCh2, t.hero.frameCh3].map((c, i) => (
                    <div key={i} className={`truncate rounded-md px-2 py-1 text-xs ${i === 2 ? 'bg-accent-soft text-accent' : 'text-ink-2'}`}>{c}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="border-t border-line bg-surface-2/40 py-16" aria-labelledby="how-h">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="how-h" className="font-display text-3xl text-ink">{t.how.title}</h2>
            <p className="mt-2 text-ink-2">{t.how.subtitle}</p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {t.how.items.map((step, i) => (
                <ScrollReveal key={i} delay={i === 1 ? 100 : i === 2 ? 200 : 0}>
                  <article className="h-full rounded-2xl border border-line bg-surface p-5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-sm font-bold text-accent">{i + 1}</span>
                    <h3 className="mt-3 font-display text-lg text-ink">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-ink-2">{step.description}</p>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-16" aria-labelledby="feat-h">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 id="feat-h" className="font-display text-3xl text-ink">{t.features.title}</h2>
            <p className="mt-2 text-ink-2">{t.features.subtitle}</p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {t.features.items.map((item, i) => {
                const Icon = FEATURE_ICONS[i];
                if (!Icon) return null;
                return (
                  <ScrollReveal key={i} delay={i % 3 === 1 ? 100 : i % 3 === 2 ? 200 : 0}>
                    <article className="h-full rounded-2xl border border-line bg-surface p-5 transition-all duration-base ease-standard hover:-translate-y-1 hover:border-accent/40 hover:shadow-[var(--shadow-1)]">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="mt-3 font-display text-lg text-ink">{item.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-ink-2">{item.description}</p>
                    </article>
                  </ScrollReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* Agent pipeline — scroll-driven motion through the generation phases */}
        <section id="pipeline" className="border-t border-line bg-surface-2/40 py-16" aria-label={t.pipeline.title}>
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <AgentPipeline />
          </div>
        </section>

        {/* Moment — decorative SVG */}
        <section className="border-t border-line bg-surface-2/40 py-16" aria-labelledby="moment-h">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h2 id="moment-h" className="font-display text-3xl text-ink">{t.moment.title}</h2>
            <p className="mt-3 font-read text-xl text-ink italic">{t.moment.quote}</p>
            <svg viewBox="0 0 900 120" fill="none" aria-hidden="true" className="mt-8 w-full h-[120px]">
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
            <h2 id="faq-h" className="font-display text-3xl text-ink text-center">{t.faq.title}</h2>
            <div className="mt-8 space-y-3">
              {t.faq.questions.map((faq) => (
                <details key={faq.question} className="group rounded-2xl border border-line bg-surface p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded font-display text-lg text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    {faq.question}
                    <ChevronDown className="h-4 w-4 shrink-0 text-ink-2 transition-transform duration-fast ease-standard group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="mt-3 leading-7 text-ink-2">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="border-t border-line bg-surface-2/40 py-16">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <h2 className="font-display text-3xl text-ink">{t.cta.title}</h2>
            <p className="mt-3 text-lg text-ink-2">{t.cta.description}</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button href={primaryHref} variant="primary" size="lg" rightIcon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}>{primaryLabel}</Button>
              {!isAuthenticated && (
                <Button href="/login" variant="secondary" size="lg">{t.cta.login}</Button>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-ink-2 sm:flex-row px-4 sm:px-6">
          <p>{t.footer.copyright}</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-accent">{t.footer.links.login}</Link>
            <Link to="/register" className="hover:text-accent">{t.footer.links.register}</Link>
            <Link to="/worlds" className="hover:text-accent">{t.footer.links.worlds}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}