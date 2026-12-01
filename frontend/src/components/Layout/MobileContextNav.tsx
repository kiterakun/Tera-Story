/**
 * MobileContextNav — the mobile replacement for the global bottom nav.
 *
 * DESIGN.md §3.3: on small screens the Reader shows a *context action
 * bar* (Chapter / Game / Tools / Map / Exit) instead of the user-level
 * bottom nav, because playthrough tools need `playthroughId` from the URL.
 *
 * The bar only renders when the URL carries a valid `playthroughId`
 * (`useParams`) — never from a store.
 */

import { Link, useLocation, useParams } from 'react-router-dom';
import { BookOpen, Layers, Wrench, Map, LogOut } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';

interface Action {
  to: string;
  labelKey: string;
  icon: LucideIcon;
}

export interface MobileContextNavProps {
  /** Owning world id so the Exit action returns to the world workspace. */
  worldId?: string | null;
}

export function MobileContextNav({ worldId = null }: MobileContextNavProps) {
  const { playthroughId } = useParams<{ playthroughId: string }>();
  const t = useTranslation();
  const location = useLocation();

  if (!playthroughId) return null;

  const exitTarget = worldId ? `/worlds/${worldId}` : '/worlds';

  const actions: Action[] = [
    { to: `/play/${playthroughId}`, labelKey: 'reader', icon: BookOpen },
    { to: `/play/${playthroughId}`, labelKey: 'game', icon: Layers },
    { to: `/play/${playthroughId}`, labelKey: 'tools', icon: Wrench },
    { to: `/playthroughs/${playthroughId}/map`, labelKey: 'playthroughMap', icon: Map },
    { to: exitTarget, labelKey: 'exit', icon: LogOut },
  ];

  return (
    <nav
      aria-label={t.context?.playthroughActions ?? 'Playthrough actions'}
      data-testid="mobile-context-nav"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-surface/95 backdrop-blur-sm safe-area-bottom"
    >
      <ul className="flex items-stretch">
        {actions.map(({ to, labelKey, icon: Icon }) => {
          const isActive = location.pathname === to || location.pathname.startsWith(`${to}/`);
          return (
            <li key={labelKey} className="flex-1">
              <Link
                to={to}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (to === `/play/${playthroughId}` && labelKey !== 'reader') {
                    document
                      .getElementById(`section-${labelKey}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 min-h-[56px] px-1 py-1.5',
                  'text-[11px] font-medium transition-colors duration-fast ease-standard',
                  isActive ? 'text-accent' : 'text-ink-2 hover:text-ink',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                )}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="truncate max-w-full">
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