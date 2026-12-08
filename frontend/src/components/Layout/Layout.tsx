/**
 * Layout — the authenticated app shell.
 *
 * Composition (DESIGN.md §3):
 *   AppHeader (ONE sticky header)   → always; row 2 = contextual segment
 *                                      (world/playthrough) when in context
 *   MobileContextNav               → mobile + playthrough context only
 *   <main id="main-content">       → route content (extra bottom padding
 *                                    on mobile so the context bar never
 *                                    covers content)
 *
 * Context comes from the URL, NEVER from a store: an unverified id must
 * not unlock context-scoped tools (RISK_REGISTER §A, FE-05/FE-06).
 */

import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from '../../i18n';
import { AppHeader, type ShellContext } from './AppHeader';
import { MobileContextNav } from './MobileContextNav';
import { useWorldStore } from '../../stores/worldStore';

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const t = useTranslation();

  // The context bars read their own params, so the shell only decides
  // which region to render. `key` forces a remount when the context
  // changes so stale ids can never leak between playthroughs.
  const worldMatch = /^\/worlds\/([^/]+)/.exec(location.pathname);
  const worldId = worldMatch?.[1] ?? null;
  // Display name only — tool visibility stays driven by the verified URL id.
  // Without this the context bar always showed the generic fallback name.
  const worldName = useWorldStore((s) =>
    (s.currentWorld?._id === worldId
      ? s.currentWorld.name
      : s.worlds.find((w) => w._id === worldId)?.name) ?? null,
  );
  const isWorldCreate = location.pathname === '/worlds/create';

  const ptMatch = /^\/(?:play|playthroughs)\/([^/]+)/.exec(location.pathname);
  // `/worlds/:worldId/playthroughs/:id` nests a playthrough under a world —
  // the trailing segment is the playthrough id even though the param is `id`.
  const nestedPtMatch = /^\/worlds\/[^/]+\/playthroughs\/([^/]+)/.exec(location.pathname);
  const playthroughId = ptMatch?.[1] ?? nestedPtMatch?.[1] ?? null;
  const isChronicle = /^\/chronicle\//.test(location.pathname);
  const chronicleMatch = isChronicle ? /^\/chronicle\/([^/]+)/.exec(location.pathname) : null;
  const resolvedPlaythroughId = playthroughId ?? chronicleMatch?.[1] ?? null;

  const showWorldBar = Boolean(worldId) && !isWorldCreate;
  const showPlaythroughBar = Boolean(resolvedPlaythroughId);
  const showMobileContext = showPlaythroughBar;
  const headerContext: ShellContext | null = showPlaythroughBar
    ? { kind: 'playthrough', id: resolvedPlaythroughId! }
    : showWorldBar
      ? { kind: 'world', id: worldId!, title: worldName }
      : null;

  if (location.pathname === '/share' || location.pathname.startsWith('/share/')) return <>{children}</>;

  return (
    <div
      data-shell-context={headerContext ? 'true' : undefined}
      data-shell-kind={headerContext?.kind}
      className="min-h-screen bg-bg text-ink"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-ink"
      >
        {t.layout.skipToContent}
      </a>

      <AppHeader context={headerContext} />

      <main
        id="main-content"
        className={
          showMobileContext
            ? 'min-h-[calc(100dvh-var(--shell-offset))] pb-16'
            : 'min-h-[calc(100dvh-var(--shell-offset))]'
        }
      >
        {children}
      </main>

      {showMobileContext && <MobileContextNav playthroughId={resolvedPlaythroughId} worldId={worldId} />}
    </div>
  );
}