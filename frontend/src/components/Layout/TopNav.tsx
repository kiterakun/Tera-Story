/**
 * TopNav — the ONLY global navigation in the app shell.
 *
 * Contains user-level destinations only: Worlds · Gallery · Achievements ·
 * Friends · Settings (+ theme switcher + account menu).
 *
 * Context-scoped tools (playthrough / world) are deliberately NOT here —
 * they live in `WorldContextBar` and `PlaythroughContextBar`, which only
 * render when a valid `worldId`/`playthroughId` comes from `useParams`.
 * See Design/DESIGN.md §3 and Plan/RISK_REGISTER.md §A.
 */

import { Link, useLocation } from 'react-router-dom';
import { LayoutGrid, Trophy, Users, Globe, Settings as SettingsIcon } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { NavLink } from './NavLink';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';
import { MobileMenu } from './MobileMenu';

export function TopNav() {
  const t = useTranslation();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-page-x md:px-page-x-lg h-16 flex items-center justify-between gap-2">
        {/* Brand — wordmark lives in the Logo component style (DESIGN.md §1.1) */}
        <Link
          to="/worlds"
          className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
        >
          <span
            aria-hidden="true"
            className="grid place-items-center w-8 h-8 rounded-lg bg-accent text-accent-ink font-display text-sm font-semibold"
          >
            TS
          </span>
          <span className="font-display text-xl text-ink group-hover:text-accent transition-colors duration-fast hidden sm:block">
            Tera<span className="text-accent">·</span>Story
          </span>
        </Link>

        {/* Desktop nav — user-level only */}
        <nav aria-label={t.layout?.primaryNavigation ?? 'Primary navigation'} className="hidden md:flex items-center gap-1">
          <NavLink to="/worlds" icon={<Globe className="w-4 h-4" aria-hidden="true" />}>
            {t.layout?.worlds ?? 'Worlds'}
          </NavLink>
          <NavLink to="/gallery" icon={<LayoutGrid className="w-4 h-4" aria-hidden="true" />}>
            {t.layout?.gallery ?? 'Gallery'}
          </NavLink>
          <NavLink to="/achievements" icon={<Trophy className="w-4 h-4" aria-hidden="true" />}>
            {t.layout?.achievements ?? 'Achievements'}
          </NavLink>
          <NavLink to="/friends" icon={<Users className="w-4 h-4" aria-hidden="true" />}>
            {t.layout?.friends ?? 'Friends'}
          </NavLink>
          <NavLink to="/settings" icon={<SettingsIcon className="w-4 h-4" aria-hidden="true" />}>
            {t.layout?.settings ?? 'Settings'}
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

      {/* Keeps the share/public routes free of auth-only chrome. */}
      <span className="sr-only" data-testid="topnav-location">
        {location.pathname}
      </span>
    </header>
  );
}