/**
 * WorldContextBar — world-scoped toolbar.
 *
 * Renders ONLY when a valid `worldId` is present in the URL
 * (`useParams`). Never falls back to a store: an unverified id must not
 * unlock world tools (RISK_REGISTER FE-05/FE-06).
 *
 * Tools: Overview · Characters · Organizations · World map · Playthroughs.
 */

import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Globe, Users, Landmark, Map, BookOpen } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { Badge, cn } from '../../design-system';

interface ContextTab {
  to: string;
  labelKey: string;
  icon: React.ReactNode;
  /** Ends matching (no nested routes). */
  end?: boolean;
}

export interface WorldContextBarProps {
  /** World name — resolved by the page, not by the shell. */
  worldName?: string | null;
}

export function WorldContextBar({ worldName = null }: WorldContextBarProps) {
  const { worldId } = useParams<{ worldId: string }>();
  const t = useTranslation();
  const location = useLocation();

  if (!worldId) return null;

  const tabs: ContextTab[] = [
    {
      to: `/worlds/${worldId}`,
      labelKey: 'overview',
      icon: <Globe className="w-4 h-4" aria-hidden="true" />,
      end: true,
    },
    {
      to: `/worlds/${worldId}`,
      labelKey: 'characters',
      icon: <Users className="w-4 h-4" aria-hidden="true" />,
    },
    {
      to: `/worlds/${worldId}`,
      labelKey: 'organizations',
      icon: <Landmark className="w-4 h-4" aria-hidden="true" />,
    },
    {
      to: `/worlds/${worldId}/map`,
      labelKey: 'worldMap',
      icon: <Map className="w-4 h-4" aria-hidden="true" />,
    },
    {
      to: `/worlds/${worldId}`,
      labelKey: 'playthroughs',
      icon: <BookOpen className="w-4 h-4" aria-hidden="true" />,
    },
  ];

  const worldsLabel = t.layout?.worlds ?? 'Worlds';

  return (
    <div
      role="region"
      aria-label={t.context?.worldRegion ?? 'World workspace'}
      className="border-b border-line bg-surface-2/60"
      data-testid="world-context-bar"
    >
      <div className="max-w-7xl mx-auto px-page-x md:px-page-x-lg py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <Badge variant="status" status="active" size="sm" className="shrink-0">
            {t.context?.inWorld ?? 'World'}
          </Badge>
          <Link
            to="/worlds"
            aria-label={`${worldsLabel} (${t.context?.backToWorld ?? 'back'})`}
            className="min-h-[44px] inline-flex items-center gap-1 rounded-lg px-2 text-sm text-ink-2 hover:text-ink hover:bg-surface transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">{worldsLabel}</span>
          </Link>
          <nav aria-label={t.context?.breadcrumb ?? 'Breadcrumb'} className="min-w-0">
            <span className="text-sm text-ink-2 truncate" aria-current="page">
              {worldName ?? t.context?.worldFallback ?? 'World'}
            </span>
          </nav>
        </div>

        <nav aria-label={t.context?.worldTools ?? 'World tools'} className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive =
              tab.to === `/worlds/${worldId}/map`
                ? location.pathname === tab.to
                : location.pathname.startsWith(`/worlds/${worldId}`) &&
                  !location.pathname.startsWith('/worlds/create');
            return (
              <Link
                key={tab.labelKey}
                to={tab.to}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  // Anchor tabs to the matching section of WorldDetail.
                  if (tab.to === `/worlds/${worldId}`) {
                    const section = document.getElementById(`section-${tab.labelKey}`);
                    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg text-sm font-medium whitespace-nowrap',
                  'transition-colors duration-fast ease-standard',
                  isActive
                    ? 'bg-accent/10 text-accent'
                    : 'text-ink-2 hover:text-ink hover:bg-surface',
                )}
              >
                {tab.icon}
                <span>{t.context?.[tab.labelKey as keyof typeof t.context] ?? tab.labelKey}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}