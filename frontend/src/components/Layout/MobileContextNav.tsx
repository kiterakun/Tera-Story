/**
 * MobileContextNav — the mobile replacement for the global bottom nav.
 *
 * DESIGN.md §3.3: on small screens the playthrough tools live in a bottom
 * action bar (Story / Map / Fate Threads / Chronicle / Back to playthrough)
 * because playthrough tools need `playthroughId` from the URL. The Game
 * panel opens from the reader page's floating dock button, not this bar.
 *
 * Navigation model: the reader page owns the "back to world" exit — the
 * bottom bar's Exit returns to the PLAYTHROUGH (it lives on the playthrough
 * page), and the header breadcrumb walks playthrough → world.
 *
 * The bar only renders when the URL carries a valid `playthroughId`
 * (`useParams`) — never from a store.
 */

import { Link, useLocation, useParams } from 'react-router-dom';
import { BookOpen, Map, GitBranch, ScrollText } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';

interface Action {
  to: string;
  labelKey: string;
  icon: LucideIcon;
}

export interface MobileContextNavProps {
  /** Owning world id — kept for call-site compatibility; the breadcrumb
   *  above already owns the world exit, so the bar carries no Exit action. */
  worldId?: string | null;
  /** URL-verified playthrough id from the shell (Layout sits OUTSIDE
   *  <Routes>, so useParams is empty there — the shell passes its
   *  regex-resolved id; without it this bar never rendered in the real app). */
  playthroughId?: string | null;
}

export function MobileContextNav({ playthroughId: playthroughIdProp = null }: MobileContextNavProps) {
  const { playthroughId: ptParam, id } = useParams<{ playthroughId?: string; id?: string }>();
  const playthroughId = playthroughIdProp ?? ptParam ?? id;
  const t = useTranslation();
  const location = useLocation();

  if (!playthroughId) return null;

  // No Exit action: leaving the playthrough is the breadcrumb's job (header
  // root link), and an extra bottom-bar exit duplicated it.
  const actions: Action[] = [
    { to: `/play/${playthroughId}`, labelKey: 'reader', icon: BookOpen },
    { to: `/playthroughs/${playthroughId}/map`, labelKey: 'playthroughMap', icon: Map },
    { to: `/play/${playthroughId}/threads`, labelKey: 'fateThreads', icon: GitBranch },
    { to: `/chronicle/${playthroughId}`, labelKey: 'chronicle', icon: ScrollText },
  ];

  return (
    <nav
      aria-label={t.context.playthroughActions}
      data-testid="mobile-context-nav"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-surface/95 backdrop-blur-sm safe-area-bottom"
    >
      <ul className="flex items-stretch">
        {actions.map(({ to, labelKey, icon: Icon }) => {
          const [toPath = '', toHash] = to.split('#');
          // Reader and the dock's Game button are two states of the same
          // /play/:id page, split only by the #section-game hash — the Reader
          // action stays lit only while the panel is closed, matching the
          // header segment's active state.
          const isActive =
            toHash
              ? location.pathname === toPath && location.hash === `#${toHash}`
              : (location.pathname === toPath || location.pathname.startsWith(`${toPath}/`)) &&
                (!toPath.startsWith('/play/') || location.hash !== '#section-game');
          return (
            <li key={labelKey} className="flex-1 min-w-0">
              <Link
                to={to}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center h-full gap-1 min-h-[56px] px-1 py-2',
                  'text-[11px] font-medium transition-colors duration-fast ease-standard',
                  isActive
                    ? 'text-accent bg-accent-soft/70 after:absolute after:inset-x-4 after:top-0 after:h-0.5 after:rounded-full after:bg-accent'
                    : 'text-ink-2 hover:text-ink hover:bg-surface-2',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset',
                )}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full text-center leading-tight text-balance">
                  {t.context?.[labelKey as keyof typeof t.context] ?? labelKey}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
