/**
 * TopNav — the global navigation row of the app shell.
 *
 * Contains user-level destinations only: Worlds · Gallery · Achievements ·
 * Friends · Settings (+ theme switcher + account menu). Context-scoped
 * tools live in the AppHeader segment row (see AppHeader.tsx), never here.
 *
 * `TopNavRow` is the row itself (used inside AppHeader's single sticky
 * header); `TopNav` wraps it in a <header> for standalone use/tests.
 */

import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutGrid, Trophy, Users, Globe, Compass, Settings as SettingsIcon, ChevronRight, BookOpen } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { NavLink } from './NavLink';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';
import { MobileMenu } from './MobileMenu';
import { useStoryStore } from '../../stores/storyStore';
import type { ShellContext } from './AppHeader';
import logo from '../../assets/logo.png';

/**
 * Two-level breadcrumb for the shell header: the context root (worlds hub
 * or the playthroughs list) and the current entity name. Keeps the global
 * row informative when a context is active, without a second nav row.
 */
function ContextCrumb({ context, worldId }: { context: ShellContext; worldId: string | null }) {
  const t = useTranslation();
  // Playthrough breadcrumb roots at the WORLD (verified id from the store),
  // never at the playthrough id — /worlds/:playthroughId is a 404.
  const rootTo =
    context.kind === 'world'
      ? '/worlds'
      : worldId
        ? `/worlds/${worldId}#section-playthroughs`
        : '/worlds';
  const rootLabel = context.kind === 'world' ? t.layout.worlds : t.context.playthroughsCrumb;

  return (
    <nav aria-label={t.layout.breadcrumb} className="flex items-center gap-1.5 min-w-0">
      <Link
        to={rootTo}
        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 transition-colors duration-fast ease-standard hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {context.kind === 'world' ? (
          <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{rootLabel}</span>
      </Link>
      <ChevronRight className="w-4 h-4 shrink-0 text-ink-2/60" aria-hidden="true" />
      <span className="truncate text-sm font-display font-medium text-ink" title={context.title ?? undefined}>
        {context.title ?? (context.kind === 'world' ? t.context.worldFallback : t.context.playthroughFallback)}
      </span>
    </nav>
  );
}

export interface TopNavRowProps {
  leading?: ReactNode;
  /** Contextual breadcrumb (world / playthrough) rendered in the global row. */
  context?: ShellContext | null;
}

export function TopNavRow({ leading, context }: TopNavRowProps) {
  const t = useTranslation();
  // Breadcrumb needs store data when the shell resolves a playthrough
  // context without explicit props (Layout has no route params): the
  // playthrough name comes from currentPlaythrough, and the WORLD id — the
  // breadcrumb's root link — comes from the world loaded alongside it. Using
  // the playthrough id here produced /worlds/<playthroughId> 404s.
  const storePlaythrough = useStoryStore((s) => s.currentPlaythrough);
  const storeWorld = useStoryStore((s) => s.world);
  const resolvedContext: ShellContext | null =
    context?.kind === 'playthrough' && !context.title
      ? {
          ...context,
          title:
            typeof storePlaythrough?.name === 'string' ? storePlaythrough.name : context.title ?? null,
        }
      : (context ?? null);
  const resolvedWorldId: string | null =
    resolvedContext?.kind === 'playthrough'
      ? (typeof storeWorld?._id === 'string' ? storeWorld._id : null)
      : null;

  return (
    <div className="max-w-7xl mx-auto px-page-x md:px-page-x-lg h-16 flex items-center justify-between gap-2">
      {leading ?? (resolvedContext ? <ContextCrumb context={resolvedContext} worldId={resolvedWorldId} /> : (
        <Link
          to="/worlds"
          className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        >
          <img src={logo} alt="" aria-hidden="true" className="h-8 w-8 rounded-lg" />
          <span className="font-display text-xl text-ink group-hover:text-accent transition-colors duration-fast hidden sm:block">
            Tera<span className="text-accent">·</span>Story
          </span>
        </Link>
      ))}

      {/* Desktop nav — user-level only */}
      <nav aria-label={t.layout.primaryNavigation} className="hidden md:flex items-center gap-1">
        <NavLink to="/worlds" icon={<Globe className="w-4 h-4" aria-hidden="true" />}>
          {t.layout.worlds}
        </NavLink>
        <NavLink to="/discover" icon={<Compass className="w-4 h-4" aria-hidden="true" />}>
          {t.layout.discover}
        </NavLink>
        <NavLink to="/gallery" icon={<LayoutGrid className="w-4 h-4" aria-hidden="true" />}>
          {t.layout.gallery}
        </NavLink>
        <NavLink to="/achievements" icon={<Trophy className="w-4 h-4" aria-hidden="true" />}>
          {t.layout.achievements}
        </NavLink>
        <NavLink to="/friends" icon={<Users className="w-4 h-4" aria-hidden="true" />}>
          {t.layout.friends}
        </NavLink>
        <NavLink to="/settings" icon={<SettingsIcon className="w-4 h-4" aria-hidden="true" />}>
          {t.layout.settings}
        </NavLink>

        <div className="w-px h-6 bg-line mx-2" aria-hidden="true" />
        <ThemeToggle />
        <UserMenu />
      </nav>

      {/* Mobile right cluster */}
      <div className="flex items-center gap-2 md:hidden">
        <ThemeToggle />
        <MobileMenu />
      </div>
    </div>
  );
}

export function TopNav({ leading }: { leading?: ReactNode }) {
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
      <TopNavRow leading={leading} />

      {/* Keeps the share/public routes free of auth-only chrome. */}
      <span className="sr-only" data-testid="topnav-location">
        {location.pathname}
      </span>
    </header>
  );
}
