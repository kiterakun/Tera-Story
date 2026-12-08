/**
 * PlaythroughContextBar — playthrough-scoped toolbar.
 *
 * Renders ONLY when a valid `playthroughId` is present in the URL
 * (`useParams`). Never falls back to a store: an unverified id must not
 * unlock playthrough tools (RISK_REGISTER FE-05/FE-06).
 *
 * Tools: Read · Game panel · Playthrough map · Fate Threads · Chronicle ·
 * Event log · Back to world.
 *
 * Used in the Reader, `/play/:id/threads`, `/chronicle/:id`,
 * `/playthroughs/:id/map`.
 */

import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, Layers, Map, GitBranch, ScrollText } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Badge } from '../../design-system';
import { useStoryStore } from '../../stores/storyStore';

/** Extracts an id from a value that may be an id or a populated object. */
function toId(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && '_id' in value) {
    const id = (value as { _id?: unknown })._id;
    if (typeof id === 'string') return id;
  }
  return null;
}

export interface PlaythroughContextBarProps {
  /** Resolved by the page (name + owning world) so the shell stays dumb. */
  playthroughName?: string | null;
  worldId?: string | null;
  worldName?: string | null;
  /** URL-verified playthrough id from the shell (Layout sits OUTSIDE
   *  <Routes>, so useParams is empty there — the shell passes its
   *  regex-resolved id). */
  playthroughId?: string | null;
}

export function PlaythroughContextBar({
  playthroughName = null,
  worldId = null,
  worldName = null,
  playthroughId: playthroughIdProp = null,
}: PlaythroughContextBarProps) {
  const params = useParams<{ playthroughId?: string; id?: string }>();
  const t = useTranslation();
  const location = useLocation();

  // The playthroughId ALWAYS comes from the URL. The store is used only
  // for display strings (name) and for the owning-world link, because a
  // `/play/:id` URL carries no world segment (RISK_REGISTER §A).
  const storePlaythrough = useStoryStore((s) => s.currentPlaythrough);
  const storeName = typeof storePlaythrough?.name === 'string' ? storePlaythrough.name : null;
  const storeWorldId = toId(storePlaythrough?.worldId);
  const resolvedWorldId =
    worldId ?? (typeof storeWorldId === 'string' ? storeWorldId : null);

  // `/play/:playthroughId`, `/playthroughs/:playthroughId/...` use
  // `playthroughId`; `/worlds/:worldId/playthroughs/:id` names it `id`.
  const playthroughId = playthroughIdProp ?? params.playthroughId ?? params.id;
  if (!playthroughId) return null;

  const tabs = [
    { to: `/play/${playthroughId}`, labelKey: 'reader', icon: <BookOpen className="w-4 h-4" aria-hidden="true" /> },
    { to: `/play/${playthroughId}#section-game`, labelKey: 'game', icon: <Layers className="w-4 h-4" aria-hidden="true" /> },
    { to: `/playthroughs/${playthroughId}/map`, labelKey: 'playthroughMap', icon: <Map className="w-4 h-4" aria-hidden="true" /> },
    { to: `/play/${playthroughId}/threads`, labelKey: 'fateThreads', icon: <GitBranch className="w-4 h-4" aria-hidden="true" /> },
    { to: `/chronicle/${playthroughId}`, labelKey: 'chronicle', icon: <ScrollText className="w-4 h-4" aria-hidden="true" /> },
  ];

  const isTabActive = (to: string) => {
    const [path, hash] = to.split('#');
    if (hash) return location.pathname === path && location.hash === `#${hash}`;
    if (location.pathname !== path) return false;
    // Reader is the default when no in-page tool hash is present.
    return !location.hash || location.hash !== '#section-game';
  };

  const backTarget = resolvedWorldId ? `/worlds/${resolvedWorldId}` : '/worlds';
  const backLabel = playthroughName ?? storeName ?? t.context.playthroughFallback;

  return (
    <div
      role="region"
      aria-label={t.context.playthroughRegion}
      className="border-b border-line bg-surface-2/60"
      data-testid="playthrough-context-bar"
    >
      <div className="max-w-7xl mx-auto px-page-x md:px-page-x-lg py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="status" status="active" size="sm" className="shrink-0">
            {t.context.inPlaythrough}
          </Badge>
          <Link
            to={backTarget}
            aria-label={`${t.context.backToWorld}${worldName ? `: ${worldName}` : ''}`}
            className="min-h-[44px] inline-flex items-center gap-1 rounded-lg px-2 text-sm text-ink-2 hover:text-ink hover:bg-surface transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">{backLabel}</span>
          </Link>
          <nav aria-label={t.context.breadcrumb} className="min-w-0">
            <span className="text-sm text-ink-2 truncate" aria-current="page">
              {playthroughName ?? t.context.playthroughFallback}
            </span>
          </nav>
        </div>

        <nav aria-label={t.context.playthroughTools} className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = isTabActive(tab.to);
            return (
              <Link
                key={tab.labelKey}
                to={tab.to}
                aria-current={isActive ? 'page' : undefined}
                aria-label={t.context?.[tab.labelKey as keyof typeof t.context] ?? tab.labelKey}
                className={
                  'inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] min-w-[44px] justify-center rounded-lg text-sm font-medium whitespace-nowrap ' +
                  'transition-colors duration-fast ease-standard ' +
                  (isActive
                    ? 'bg-accent/10 text-accent'
                    : 'text-ink-2 hover:text-ink hover:bg-surface')
                }
              >
                {tab.icon}
                <span className="hidden sm:inline">{t.context?.[tab.labelKey as keyof typeof t.context] ?? tab.labelKey}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}