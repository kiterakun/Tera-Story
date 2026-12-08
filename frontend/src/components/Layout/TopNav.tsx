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
import { LayoutGrid, Trophy, Users, Globe, Compass, Settings as SettingsIcon } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { NavLink } from './NavLink';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';
import { MobileMenu } from './MobileMenu';
import logo from '../../assets/logo.png';

export function TopNavRow({ leading }: { leading?: ReactNode }) {
  const t = useTranslation();

  return (
    <div className="max-w-7xl mx-auto px-page-x md:px-page-x-lg h-16 flex items-center justify-between gap-2">
      {leading ?? (
        <Link
          to="/worlds"
          className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        >
          <img src={logo} alt="" aria-hidden="true" className="h-8 w-8 rounded-lg" />
          <span className="font-display text-xl text-ink group-hover:text-accent transition-colors duration-fast hidden sm:block">
            Tera<span className="text-accent">·</span>Story
          </span>
        </Link>
      )}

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
