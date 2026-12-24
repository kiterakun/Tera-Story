import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Landmark } from 'lucide-react';
import type { EntityData } from '../../EntityDetailModal';
import type { useTranslation } from '../../../i18n';
import { useStoryStore } from '../../../stores/storyStore';
import { ORGANIZATION_STATUS_STYLES } from '../../../design-system/colors';
import { Spinner } from '../../../design-system/Spinner';
import { getImageUrl } from '../../../utils/url';
import type { Organization } from '@/types';

interface OrganizationsTabProps {
  /**
   * Both ids are required: the endpoint is
   * `/worlds/:worldId/playthroughs/:playthroughId/organizations`.
   * The store's `fetchOrganizations` needs both, and the Reader never
   * calls it — so this tab fetches on mount (W2-S04).
   */
  worldId: string;
  playthroughId: string;
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  t: ReturnType<typeof useTranslation>;
}

export function OrganizationsTab({
  worldId,
  playthroughId,
  setDetailEntity,
  t,
}: OrganizationsTabProps) {
  const organizations = useStoryStore((s) => s.organizations);
  const fetchOrganizations = useStoryStore((s) => s.fetchOrganizations);

  /**
   * The store's `fetchOrganizations` resolves into the org list itself,
   * so "loaded" is "the list is non-empty OR the fetch settled with no
   * error". We avoid a local `isLoading` state (which would mean calling
   * setState inside an effect) by tracking the fetch promise instead.
   */
  const fetchRef = useRef<Promise<void> | null>(null);
  const [fetchState, setFetchState] = useState<'loading' | 'done'>('loading');

  useEffect(() => {
    let cancelled = false;
    const promise = fetchOrganizations(worldId, playthroughId);
    fetchRef.current = promise;
    void promise
      .catch(() => { /* store logs; empty state covers it */ })
      .then(() => { if (!cancelled) setFetchState('done'); });
    return () => { cancelled = true; };
  }, [worldId, playthroughId, fetchOrganizations]);

  if (fetchState === 'loading') {
    return (
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-line bg-surface px-6 py-14">
        <Spinner size="md" />
      </div>
    );
  }

  if (organizations.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">
          {t.playthrough.noOrganizations}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 animate-fade-in">
      {organizations.map((org: Organization) => {
        const statusStyle =
          ORGANIZATION_STATUS_STYLES[org.status as keyof typeof ORGANIZATION_STATUS_STYLES] ||
          'text-ink-2 bg-surface-2';
        return (
          <button
            key={org._id}
            type="button"
            onClick={() => setDetailEntity({ type: 'organization', data: org })}
            className="w-full bg-surface rounded-[var(--radius-card)] border border-line p-4 shadow-sm cursor-pointer hover:bg-accent-soft transition-colors duration-fast ease-standard text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:p-5"
          >
            <div className="flex items-start gap-3">
              {org.imageUrl ? (
                <img
                  src={getImageUrl(org.imageUrl)}
                  alt={org.name}
                  className="h-16 w-16 shrink-0 rounded-lg object-cover border border-line"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-surface border border-line text-ink-2"
                >
                  <Landmark size={24} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-display text-base leading-snug text-ink">{org.name}</h4>
                    <p className="mt-1 inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-sans font-medium uppercase tracking-wide text-accent">{org.type}</p>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${statusStyle}`}>
                    {t.entityStatus[org.status as keyof typeof t.entityStatus] || org.status}
                  </span>
                </div>
                {org.description && (
                  <p className="text-xs font-sans leading-relaxed text-ink-2 mt-2.5 line-clamp-2">{org.description}</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-sans text-ink-2">
                  <span className="rounded-full border border-line bg-bg px-2.5 py-1">
                    {t.characterPanel.membersCount.replace(
                      '{count}',
                      String(Array.isArray(org.memberIds) ? org.memberIds.length : 0),
                    )}
                  </span>
                  {org.dynamicStats.length > 0 && (
                    <span className="rounded-full border border-line bg-bg px-2.5 py-1">
                      {t.characterPanel.statsCount.replace('{count}', String(org.dynamicStats.length))}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}