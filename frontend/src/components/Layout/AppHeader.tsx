/**
 * AppHeader — the ONE sticky app shell header.
 *
 * Row 1 (global): brand — or, when a context is active, a two-level
 * breadcrumb (worlds hub / playthroughs list › current entity) that is also
 * the back link. Row 2 (context only): the segmented tool nav. On mobile the
 * playthrough segment row hides because MobileContextNav (bottom bar) owns
 * contextual navigation there; the world segment stays (scrollable).
 *
 * Context ids/titles come from Layout (URL-regex resolved — Layout sits
 * outside <Routes>, so useParams is empty in the shell).
 */

import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Globe, Map, GitBranch, ScrollText } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';
import { scrollToSection } from '../../utils/scrollToSection';
import { TopNavRow } from './TopNav';

export interface ShellContext {
  kind: 'world' | 'playthrough';
  id: string;
  /** World context title resolved by the shell (world name). Playthrough
   *  titles resolve from the story store below like the old context bar. */
  title?: string | null;
}

interface SegmentTab {
  to: string;
  labelKey: string;
  icon: React.ReactNode;
}

function ContextSegment({ context }: { context: ShellContext }) {
  const t = useTranslation();
  const location = useLocation();

  const tabs: SegmentTab[] =
    context.kind === 'world'
      ? [
          { to: `/worlds/${context.id}#section-overview`, labelKey: 'overview', icon: <Globe className="w-4 h-4" aria-hidden="true" /> },
          { to: `/worlds/${context.id}/map/customize`, labelKey: 'worldMap', icon: <Map className="w-4 h-4" aria-hidden="true" /> },
          { to: `/worlds/${context.id}#section-playthroughs`, labelKey: 'playthroughs', icon: <BookOpen className="w-4 h-4" aria-hidden="true" /> },
        ]
      : [
          { to: `/play/${context.id}`, labelKey: 'reader', icon: <BookOpen className="w-4 h-4" aria-hidden="true" /> },
          // No "Game" tab: the Game panel opens from the reader page's
          // floating dock button (same #section-game hash contract).
          { to: `/playthroughs/${context.id}/map`, labelKey: 'playthroughMap', icon: <Map className="w-4 h-4" aria-hidden="true" /> },
          { to: `/play/${context.id}/threads`, labelKey: 'fateThreads', icon: <GitBranch className="w-4 h-4" aria-hidden="true" /> },
          { to: `/chronicle/${context.id}`, labelKey: 'chronicle', icon: <ScrollText className="w-4 h-4" aria-hidden="true" /> },
        ];

  const isActive = (tab: SegmentTab): boolean => {
    const [path, hash] = tab.to.split('#');
    if (context.kind === 'world') {
      if (tab.labelKey === 'worldMap') return location.pathname === path;
      const current = location.hash ? location.hash.replace('#section-', '') : 'overview';
      return location.pathname === `/worlds/${context.id}` && current === tab.labelKey;
    }
    if (hash) return location.pathname === path && location.hash === `#${hash}`;
    if (location.pathname !== path) return false;
    // Reader is the default when no in-page tool hash is present.
    return !location.hash || location.hash !== '#section-game';
  };

  // Re-clicking the ALREADY-active hash tab changes no URL and re-runs no
  // hash effect on the destination page — scroll the mounted section here.
  const handleTabClick = (tab: SegmentTab) => () => {
    if (context.kind !== 'world') return;
    const hashId = tab.to.split('#')[1];
    if (!hashId || location.hash !== `#${hashId}`) return;
    scrollToSection(hashId);
  };

  const hiddenOnMobile = context.kind === 'playthrough' ? 'hidden md:block' : undefined;

  return (
    <div
      data-testid="context-segment"
      className={cn(
        'border-t border-line bg-surface-2/50',
        hiddenOnMobile,
      )}
    >
      <nav
        aria-label={context.kind === 'world' ? t.context.worldTools : t.context.playthroughTools}
        className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-page-x py-1.5 md:px-page-x-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const active = isActive(tab);
          const label = t.context?.[tab.labelKey as keyof typeof t.context] ?? tab.labelKey;
          return (
            <Link
              key={tab.labelKey}
              to={tab.to}
              onClick={handleTabClick(tab)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              title={label}
              className={cn(
                'relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius)] px-3.5 py-2 text-sm font-medium transition-colors duration-fast ease-standard',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                active
                  ? 'bg-surface text-accent font-semibold shadow-[var(--shadow-1)] ring-1 ring-accent/30 after:absolute after:inset-x-3.5 after:bottom-1 after:h-0.5 after:rounded-full after:bg-accent'
                  : 'text-ink-2 hover:bg-surface hover:text-ink focus-visible:bg-surface',
              )}
            >
              {tab.icon}
              <span className={context.kind === 'playthrough' ? 'hidden lg:inline' : undefined}>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AppHeader({ context }: { context: ShellContext | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
      <TopNavRow context={context} />
      {context && <ContextSegment context={context} />}
    </header>
  );
}
