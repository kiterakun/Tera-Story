/**
 * WorldTabs — world-scoped tab panels for WorldDetailPage.
 *
 * A world tab only ever shows world-level data. Characters and organizations
 * are created and changed inside a single playthrough, so they are not
 * exposed here (and never were world-level data on the backend). The shell's
 * WorldContextBar mirrors these three tabs.
 */

import type { FC, KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';
import { WORLD_TABS, sectionId, type WorldTabId } from './worldTabs.contract';

interface WorldTabsProps {
  worldId: string;
  active: WorldTabId;
  onTabChange: (tab: WorldTabId) => void;
  /** Rendered inside the overview panel (lore, hero, resource templates). */
  overview: React.ReactNode;
  /** Rendered inside the playthroughs panel (the existing list + actions). */
  playthroughs: React.ReactNode;
  className?: string;
}

export const WorldTabs: FC<WorldTabsProps> = ({
  worldId,
  active,
  onTabChange,
  overview,
  playthroughs,
  className,
}) => {
  const t = useTranslation();

  const tabLabel = (id: WorldTabId): string => {
    const key = WORLD_TABS.find((tb) => tb.id === id)?.labelKey ?? id;
    return t.context?.[key as keyof typeof t.context] ?? key;
  };

  // Roving-tabindex tabs must be operable with the keyboard: inactive tabs sit
  // at tabIndex=-1, so without arrow-key handling a keyboard user could never
  // reach the other tabs. Arrow / Home / End move focus and activate.
  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % WORLD_TABS.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + WORLD_TABS.length) % WORLD_TABS.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = WORLD_TABS.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const nextTab = WORLD_TABS[nextIndex]!;
    onTabChange(nextTab.id);
    document.getElementById(`world-tab-${nextTab.id}`)?.focus();
  };

  return (
    <div className={className}>
      {/* Tab list — mirrors WorldContextBar so keyboard users get the same
          model here (role=tablist) instead of unrelated anchor links. */}
      <div
        role="tablist"
        aria-label={t.context?.worldRegion ?? 'World workspace'}
        className="flex items-center gap-1 overflow-x-auto border-b border-line"
      >
        {WORLD_TABS.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`world-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`world-panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => onTabChange(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, index)}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] -mb-px text-sm font-medium whitespace-nowrap',
              'border-b-2 transition-colors duration-fast ease-standard',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
              active === tab.id
                ? 'border-accent text-accent'
                : 'border-transparent text-ink-2 hover:text-ink hover:border-line',
            )}
          >
            {tabLabel(tab.id)}
          </button>
        ))}
      </div>

      <div id={sectionId('overview')} role="tabpanel" aria-labelledby="world-tab-overview" hidden={active !== 'overview'} className="pt-6">
        {overview}
      </div>

      <div id={sectionId('worldMap')} role="tabpanel" aria-labelledby="world-tab-worldMap" hidden={active !== 'worldMap'} className="pt-6">
        {/* The map lives on its own route: "Bản đồ thế giới" must never be
            confused with the playthrough map (/playthroughs/:id/map). */}
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <p className="text-sm text-ink-2 mb-5">{t.worldDetail.openWorldMapHint}</p>
          <Link
            to={`/worlds/${worldId}/map`}
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-accent text-accent-ink hover:bg-accent/90 text-sm font-medium transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {t.worldDetail.openWorldMap}
          </Link>
        </div>
      </div>

      <div id={sectionId('playthroughs')} role="tabpanel" aria-labelledby="world-tab-playthroughs" hidden={active !== 'playthroughs'} className="pt-6">
        {active === 'playthroughs' && playthroughs}
      </div>
    </div>
  );
};

export default WorldTabs;
