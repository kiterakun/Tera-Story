import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ArrowUp, BookOpen, ChevronDown, Globe2, History, Map, Menu, Play, Plus, Users, X,
} from 'lucide-react';
import { persistLanguage, useTranslation, type Translations } from '../i18n';
import { useAuthStore } from '../stores/authStore';
import { AgentPipeline } from '../components/landing/AgentPipeline';
import { StoryPreview } from '../components/landing/StoryPreview';
import { HeroArt } from '../components/landing/HeroArt';
import atlas from '../assets/landing/atlas.webp';
import '../components/landing/landing.css';

const featureIcons = [Map, Users, History] as const;

function Masthead({ t, signedIn, onLanguageChange }: {
  t: Translations;
  signedIn: boolean;
  onLanguageChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setOpen(false);

  return (
    <header className="ts-header" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <nav className="ts-wrap ts-nav" aria-label={t.nav.ariaLabel}>
        <a className="ts-brand" href="#top" onClick={() => setOpen(false)}>
          <span className="ts-mark" aria-hidden="true"><BookOpen size={34} strokeWidth={1.55} /></span>
          {t.nav.brand}
        </a>
        <div className="ts-account">
          {!signedIn && (
            <>
              <button className="ts-language" type="button" onClick={onLanguageChange}
                aria-label={t.nav.switchLanguage} title={t.nav.switchLanguage}>
                <Globe2 size={17} aria-hidden="true" />{t.nav.language}
              </button>
              <Link className="ts-login" to="/login">{t.nav.login}</Link>
            </>
          )}
          <Link className="ts-signup" to={signedIn ? '/worlds' : '/register'}>
            {signedIn ? t.nav.enterWorlds : t.nav.register}
          </Link>
          <button type="button" ref={toggle} className="ts-toggle" aria-expanded={open}
            aria-controls="landing-menu" aria-label={open ? t.nav.close : t.nav.open}
            onClick={() => setOpen(!open)}>
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        <div id="landing-menu" className="ts-links" data-open={open}>
          <a href="#preview" onClick={closeMenu}>{t.nav.preview}</a>
          <a href="#how" onClick={closeMenu}>{t.nav.how}</a>
          <a href="#faq" onClick={closeMenu}>{t.nav.faq}</a>
          {!signedIn && <Link className="ts-mobile-login" to="/login" onClick={closeMenu}>{t.nav.login}</Link>}
        </div>
      </nav>
    </header>
  );
}

export default function LandingPage() {
  const signedIn = useAuthStore(s => s.isAuthenticated);
  const [guestLanguage, setGuestLanguage] = useState<string>();
  const language = signedIn ? undefined : guestLanguage;
  const t = useTranslation(language);
  const locale = t.nav.language.toLowerCase();
  const primary = (
    <Link className="ts-button ts-primary" to={signedIn ? '/worlds' : '/register'}>
      {signedIn ? t.nav.enterWorlds : t.nav.getStarted}
      <ArrowRight size={19} aria-hidden="true" />
    </Link>
  );

  function switchLanguage() {
    const next = locale === 'vi' ? 'en' : 'vi';
    persistLanguage(next);
    setGuestLanguage(next);
  }

  useEffect(() => {
    const previous = document.title;
    document.title = `${t.nav.brand} · ${t.hero.eyebrow}`;
    return () => { document.title = previous; };
  }, [t]);

  // The landing page is lazy-loaded, so an initial fragment may arrive before its section.
  useEffect(() => {
    if (window.location.hash === '#preview') {
      document.getElementById('preview')?.scrollIntoView({ behavior: 'instant' });
    }
  }, []);

  return (
    <div id="top" className="ts-landing" lang={locale} data-theme="library">
      <meta name="description" content={t.hero.subtitle} />
      <a href="#content" className="ts-skip">{t.skipToContent}</a>
      <Masthead t={t} signedIn={signedIn} onLanguageChange={switchLanguage} />

      <main id="content">
        <section className="ts-hero" aria-labelledby="hero-h" data-enter="">
          <div className="ts-wrap">
            <div className="ts-intro">
              <p className="ts-kicker">{t.hero.eyebrow}</p>
              <h1 id="hero-h">{t.hero.title} <em>{t.hero.titleAccent}</em></h1>
              <p className="ts-lead">{t.hero.subtitle}</p>
              <div className="ts-actions">
                {primary}
                <a className="ts-button ts-secondary" href="#preview">
                  <Play size={17} aria-hidden="true" />{t.hero.ctaSecondary}
                </a>
              </div>
            </div>
          </div>
          <a className="ts-scroll" href="#preview">
            {t.hero.scroll}<ChevronDown size={19} aria-hidden="true" />
          </a>
          <HeroArt t={t} />
        </section>

        <StoryPreview t={t} signedIn={signedIn} />

        <section className="ts-how ts-section" id="how" aria-labelledby="how-h">
          <div className="ts-wrap">
            <div className="ts-book" aria-hidden="true">
              <img src={atlas} alt="" width="1774" height="887" loading="lazy" />
            </div>
            <div>
              <h2 id="how-h"><span className="ts-kicker">{t.how.eyebrow}</span>{t.how.title}</h2>
              <ul id="features">
                {t.how.items.map((item, i) => {
                  const Icon = featureIcons[i]!;
                  return (
                    <li key={item.title}>
                      <Icon size={23} aria-hidden="true" />
                      <div><h3>{item.title}</h3><p>{item.description}</p></div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>

        <section className="ts-faq ts-section" id="faq" aria-labelledby="faq-h">
          <div className="ts-wrap">
            <h2 id="faq-h"><span className="ts-kicker">{t.faq.eyebrow}</span>{t.faq.title}</h2>
            <div className="ts-questions">
              {t.faq.questions.map(item => (
                <details key={item.question}>
                  <summary>{item.question}<Plus size={20} aria-hidden="true" /></summary>
                  <p>{item.answer}</p>
                </details>
              ))}
              <details id="pipeline">
                <summary>{t.pipeline.title}<Plus size={20} aria-hidden="true" /></summary>
                <AgentPipeline language={language} />
              </details>
            </div>
          </div>
        </section>
      </main>

      <footer className="ts-footer">
        <div className="ts-wrap">
          <div className="ts-closing">
            <h2>{t.cta.title}</h2>
            {primary}
          </div>
          <div className="ts-baseline">
            <span>{t.footer.copyright}</span>
            <a href="#top">{t.footer.top}<ArrowUp size={16} aria-hidden="true" /></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
