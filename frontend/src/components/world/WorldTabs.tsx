/**
 * WorldTabs — world-scoped tab panels for WorldDetailPage.
 *
 * The WorldContextBar announces five tabs (Overview · Characters ·
 * Organizations · World map · Playthroughs). Before W3-S03 four of them
 * pointed at the same route with a `#section-*` anchor that did not exist
 * in the DOM, so three of the five tabs did nothing at all.
 *
 * Scope rule (IMPLEMENTATION_PLAN §1.2 / W3-S03 must-do b): a world-scoped
 * tab only ever shows world-level data. The backend has no world-level
 * character or organization endpoint — both are playthrough-scoped
 * (`/playthroughs/:id/characters`, `/worlds/:worldId/playthroughs/:id/organizations`).
 * So these two panels aggregate across the world's playthroughs instead of
 * pretending to be their own dataset, and never show inventory / echoes /
 * combat / archive state that belongs to a single playthrough.
 */

import { useEffect, useState, type FC } from 'react';
import { Link } from 'react-router-dom';
import { Landmark, Loader2, Users } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';
import { Spinner } from '../../design-system/Spinner';
import { Badge, Card, CardBody } from '../../design-system';
import * as playthroughApi from '../../services/playthroughApi';
import type { Playthrough } from '../../services/playthroughApi';
import { listOrganizations } from '../../services/organizationApi';
import type { Organization } from '../../types';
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

interface CharacterRow {
  _id: string;
  name: string;
  role: string;
  playthroughName: string;
  playthroughId: string;
}

interface OrgRow {
  _id: string;
  name: string;
  description?: string;
  status: string;
  playthroughName: string;
  playthroughId: string;
}

/**
 * Fetches characters (or organizations) for every playthrough of a world.
 * `Promise.allSettled` on purpose: one playthrough failing (deleted out of
 * band, network blip) must not blank the other playthroughs' rows.
 *
 * `load` returns the rows already tagged with their playthrough, so the
 * entity → row projection stays at the call site where the field names live.
 */
function useWorldEntities<T>(
  worldId: string,
  enabled: boolean,
  load: (pt: Playthrough) => Promise<Array<T & { playthroughName: string; playthroughId: string }>>,
): { rows: T[]; isLoading: boolean; failedCount: number } {
  const [rows, setRows] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failedCount, setFailedCount] = useState(0);

  useEffect(() => {
    if (!enabled || !worldId) return;
    let cancelled = false;
    setIsLoading(true);
    (async () => {
      try {
        const list = await playthroughApi.listPlaythroughs(worldId);
        const results = await Promise.allSettled(list.map((pt) => load(pt)));
        if (cancelled) return;
        const collected: T[] = [];
        let failed = 0;
        results.forEach((res, i) => {
          const pt = list[i];
          if (res.status !== 'fulfilled' || !pt) {
            failed += 1;
            return;
          }
          for (const item of res.value) {
            collected.push({ ...item, playthroughName: pt.name, playthroughId: pt._id } as T);
          }
        });
        setRows(collected);
        setFailedCount(failed);
      } catch {
        if (!cancelled) setFailedCount((n) => n + 1);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // `load` is defined in the caller with useCallback-stable deps in mind;
    // re-running on identity change would refetch on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, enabled]);

  return { rows, isLoading, failedCount };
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

  const characters = useWorldEntities<CharacterRow>(
    worldId,
    active === 'characters',
    async (pt) => {
      const chars = await playthroughApi.listCharacters(pt._id);
      return chars.map((c) => ({
        _id: c._id,
        name: c.name,
        role: c.role,
        playthroughName: pt.name,
        playthroughId: pt._id,
      }));
    },
  );
  const organizations = useWorldEntities<OrgRow>(
    worldId,
    active === 'organizations',
    async (pt) => {
      const orgs: Organization[] = await listOrganizations(worldId, pt._id);
      return orgs.map((o) => ({
        _id: o._id,
        name: o.name,
        description: o.description,
        status: o.status,
        playthroughName: pt.name,
        playthroughId: pt._id,
      }));
    },
  );

  const tabLabel = (id: WorldTabId): string => {
    const key = WORLD_TABS.find((tb) => tb.id === id)?.labelKey ?? id;
    return t.context?.[key as keyof typeof t.context] ?? key;
  };

  return (
    <div className={className}>
      {/* Tab list — mirrors WorldContextBar so keyboard users get the same
          model here (role=tablist) instead of five unrelated anchor links. */}
      <div
        role="tablist"
        aria-label={t.context?.worldRegion ?? 'World workspace'}
        className="flex items-center gap-1 overflow-x-auto border-b border-line"
      >
        {WORLD_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`world-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls={`world-panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => onTabChange(tab.id)}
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

      <div id={sectionId('characters')} role="tabpanel" aria-labelledby="world-tab-characters" hidden={active !== 'characters'} className="pt-6">
        {active === 'characters' && (
          <EntityGrid
            isLoading={characters.isLoading}
            failedCount={characters.failedCount}
            emptyTitle={t.worldDetail.noCharactersInWorld}
            emptyHint={t.worldDetail.noCharactersInWorldHint}
            count={characters.rows.length}
            countLabel={t.worldDetail.charactersCount}
          >
            {characters.rows.map((row) => (
              <Card key={`${row.playthroughId}-${row._id}`} variant="interactive" className="h-full">
                <CardBody>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <Users className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
                    <Badge size="sm" shape="square">
                      {row.role === 'protagonist' ? t.characterCreate?.protagonist ?? 'Protagonist' : row.role}
                    </Badge>
                  </div>
                  <h4 className="font-display text-base text-ink">{row.name}</h4>
                  <p className="text-xs text-ink-2 mt-1">
                    <Link to={`/worlds/${worldId}/playthroughs/${row.playthroughId}`} className="hover:text-accent">
                      {row.playthroughName}
                    </Link>
                  </p>
                </CardBody>
              </Card>
            ))}
          </EntityGrid>
        )}
      </div>

      <div id={sectionId('organizations')} role="tabpanel" aria-labelledby="world-tab-organizations" hidden={active !== 'organizations'} className="pt-6">
        {active === 'organizations' && (
          <EntityGrid
            isLoading={organizations.isLoading}
            failedCount={organizations.failedCount}
            emptyTitle={t.worldDetail.noOrganizationsInWorld}
            emptyHint={t.worldDetail.noOrganizationsInWorldHint}
            count={organizations.rows.length}
            countLabel={t.worldDetail.organizationsCount}
          >
            {organizations.rows.map((row) => (
              <Card key={`${row.playthroughId}-${row._id}`} className="h-full">
                <CardBody>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <Landmark className="w-5 h-5 text-accent shrink-0" aria-hidden="true" />
                    <Badge variant="status" status={row.status === 'active' ? 'active' : 'missing'} size="sm">
                      {row.status}
                    </Badge>
                  </div>
                  <h4 className="font-display text-base text-ink">{row.name}</h4>
                  {row.description && <p className="text-xs text-ink-2 mt-1 line-clamp-2">{row.description}</p>}
                  <p className="text-xs text-ink-2 mt-1">
                    <Link to={`/worlds/${worldId}/playthroughs/${row.playthroughId}`} className="hover:text-accent">
                      {row.playthroughName}
                    </Link>
                  </p>
                </CardBody>
              </Card>
            ))}
          </EntityGrid>
        )}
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

interface EntityGridProps {
  isLoading: boolean;
  failedCount: number;
  emptyTitle: string;
  emptyHint: string;
  count: number;
  countLabel: string;
  children: React.ReactNode;
}

function EntityGrid({
  isLoading,
  failedCount,
  emptyTitle,
  emptyHint,
  count,
  countLabel,
  children,
}: EntityGridProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-2" role="status">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        {emptyTitle}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-2 tabular-nums">{countLabel.replace('{count}', String(count))}</p>
        {failedCount > 0 && (
          <Spinner size="sm" className="text-warning" aria-label="partial" />
        )}
      </div>
      {count === 0 ? (
        <div className="rounded-2xl border border-dashed border-line py-12 text-center">
          <p className="text-sm text-ink-2">{emptyTitle}</p>
          <p className="text-xs text-ink-2 mt-1">{emptyHint}</p>
        </div>
      ) : (
        <ul role="list" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {children}
        </ul>
      )}
    </div>
  );
}

export default WorldTabs;