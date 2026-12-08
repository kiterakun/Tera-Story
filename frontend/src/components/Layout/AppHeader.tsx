/**
 * AppHeader — the ONE sticky app header.
 *
 * Row 1 is the global TopNav row (brand or context back+title). Row 2 (when
 * a world/playthrough context exists) is the contextual segmented nav —
 * the single owner of context switching, replacing the old second-row
 * WorldContextBar/PlaythroughContextBar and the duplicated in-page
 * tab/button sets. On mobile the playthrough segment row hides because
 * MobileContextNav (bottom bar) owns contextual navigation there; the
 * world segment row stays (scrollable) since there is no bottom bar.
 *
 * The context id/title come from Layout (URL-regex resolved — Layout sits
 * outside <Routes>, so useParams is empty in the shell).
 */

import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, BookOpen, Globe, Layers, Map, GitBranch, ScrollText } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';
import { useStoryStore } from '../../stores/storyStore';
import { scrollToSection } from '../../utils/scrollToSection';
import { TopNavRow } from './TopNav';

export interface ShellContext {
  kind: 'world' | 'playthrough';
  id: string;
  /** World context title resolved by the shell (world name). Playthrough
   *  titles resolve from the story store below like the old context bar. */
  title?: string | null;
}

/** Extracts an id from a value that may be an id or a populated object. */
function toId(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && '_id' in value) {
    const id = (value as { _id?: unknown })._id;
    return typeof id === 'string' ? id : null;
  }
  return null;
}

function ContextLeading({ context }: { context: ShellContext }) {
  const t = useTranslation();
  const storePlaythrough = useStoryStore((s) => s.currentPlaythrough);
  const storeName =
    context.kind === 'playthrough' && typeof storePlaythrough?.name === 'string' ? storePlaythrough.name : null;
  const storeWorldId =
    context.kind === 'playthrough' ? toId(storePlaythrough?.worldId) : null;

  if (context.kind === 'world') {
    return (
      <div className="flex min-w-0 items-center gap-2">
        <Link
          to="/worlds"
          aria-label={`${t.layout.worlds} (${t.context.backToWorld})`}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </Link>
        <span className="min-w-0 truncate text-sm font-medium text-ink">
          {context.title ?? t.context.worldFallback}
        </span>
      </div>
    );
  }

  const backTarget = storeWorldId ? `/worlds/${storeWorldId}` : '/worlds';
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Link
        to={backTarget}
        aria-label={`${t.context.backToWorld}${context.title ? `: ${context.title}` : ''}`}
        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ArrowLeft className="w-5 h-5" aria-hidden="true" />
      </Link>
      <span className="min-w-0 truncate text-sm font-medium text-ink">
        {context.title ?? storeName ?? t.context.playthroughFallback}
      </span>
    </div>
  );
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
          { to: `/play/${context.id}#section-game`, labelKey: 'game', icon: <Layers className="w-4 h-4" aria-hidden="true" /> },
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

  // First clicks are owned by the destination page (WorldDetailPage scrolls
  // when its hash changes, after async data lands) — the header must not
  // scroll before the target page mounts. But re-clicking the ALREADY-active
  // hash tab changes nothing in the URL, so no hash effect re-runs; scroll
  // the already-mounted section here instead.
  const handleTabClick = (tab: SegmentTab) => () => {
    if (context.kind !== 'world') return;
    const hashId = tab.to.split('#')[1];
    if (!hashId || location.hash !== `#${hashId}`) return;
    scrollToSection(hashId);
  };

  return (
    <div
      data-testid="context-segment"
      className={cn(
        'border-t border-line/60 bg-surface-2/40',
        context.kind === 'playthrough' && 'hidden md:block',
      )}
    >
      <nav
        aria-label={context.kind === 'world' ? t.context.worldTools : t.context.playthroughTools}
        className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-page-x md:px-page-x-lg"
      >
        {tabs.map((tab) => {
          const active = isActive(tab);
          const label = t.context?.[tab.labelKey as keyof typeof t.context] ?? tab.labelKey;
          return (
            <Link
              key={tab.labelKey}
              to={tab.to}
              onClick={handleTabClick(tab)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-fast ease-standard',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                active ? 'bg-accent/10 text-accent' : 'text-ink-2 hover:bg-surface hover:text-ink',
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
      <TopNavRow leading={context ? <ContextLeading context={context} /> : undefined} />
      {context && <ContextSegment context={context} />}
    </header>
  );
}
