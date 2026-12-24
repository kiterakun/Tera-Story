import { useState } from 'react';
import { RotateCcw, ChevronRight } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import type { Character, Item, SpecialItem } from '../../../services/playthroughApi';
import type { Organization } from '../../../types/entities';
import { useTranslation } from '../../../i18n';
import type { MapNode } from '../../../services/mapApi';
import type { EntityData } from '../../EntityDetailModal';
import { Button } from '../../../design-system';

export interface ArchivedEntities {
  characters: Character[];
  items: Item[];
  specialItems: SpecialItem[];
  locations: MapNode[];
  organizations: Organization[];
}

interface ArchiveTabProps {
  archived: ArchivedEntities | null;
  isLoading: boolean;
  archiveError?: string | null;
  onRetry?: () => void;
  restoreEntity: (entityType: 'character' | 'item' | 'special-item' | 'location' | 'organization', entityId: string) => Promise<void>;
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  t: ReturnType<typeof useTranslation>;
}

export function ArchiveTab({ archived, isLoading, archiveError, onRetry, restoreEntity, setDetailEntity, t }: ArchiveTabProps) {
  // One restore at a time: a double-click previously fired a second POST,
  // whose 404 replaced the whole tab with an error pane.
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const handleRestore = (entityType: Parameters<ArchiveTabProps['restoreEntity']>[0], entityId: string) => {
    if (restoringId) return;
    setRestoringId(entityId);
    void restoreEntity(entityType, entityId).finally(() => setRestoringId(null));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">{t.playthrough.loading}</p>
      </div>
    );
  }

  if (archiveError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-6 py-14 text-center">
        <p role="alert" className="text-sm font-sans text-danger break-words">{archiveError}</p>
        <Button variant="secondary" size="sm" onClick={() => onRetry?.()}>{t.playthrough.retry}</Button>
      </div>
    );
  }

  if (!archived || (
    archived.characters.length === 0 &&
    archived.items.length === 0 &&
    archived.specialItems.length === 0 &&
    archived.locations.length === 0 &&
    archived.organizations.length === 0
  )) {
    return (
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">{t.playthrough.noArchived}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
        {/* Characters */}
        {archived.characters.length > 0 && (
          <div>
            <h4 className="mb-2.5 font-display text-base text-ink">{t.characterPanel.characters}</h4>
            <div className="space-y-2">
              {archived.characters.map(char => (
                <div key={char._id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3.5 shadow-sm sm:p-4">
                  <button
                    type="button"
                    onClick={() => setDetailEntity({ type: 'character', data: char })}
                    className="flex-1 min-w-0 text-left flex items-center gap-1.5 group"
                    aria-label={t.playthrough.viewDetail}
                  >
                    <span className="text-sm text-ink truncate group-hover:text-accent transition-colors">{char.name}</span>
                    <span className="text-xs text-ink-2 shrink-0">{char.role === 'protagonist' ? t.characterCard.protagonist : t.characterCard.npc}</span>
                    {char.status !== 'active' && (
                      <span className="text-xs text-ink-2 shrink-0">({t.entityStatus[char.status as keyof typeof t.entityStatus] || char.status})</span>
                    )}
                    <ChevronRight size={14} className="text-ink-2 shrink-0 ml-auto" aria-hidden="true" />
                  </button>
                  <button
                    disabled={restoringId !== null}
                    onClick={() => handleRestore('character', char._id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius)] bg-accent-soft px-3 py-2 text-xs font-sans font-medium text-accent transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    {t.playthrough.restore}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Items */}
        {archived.items.length > 0 && (
          <div>
            <h4 className="mb-2.5 font-display text-base text-ink">{t.characterPanel.items}</h4>
            <div className="space-y-2">
              {archived.items.map(item => (
                <div key={item._id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3.5 shadow-sm sm:p-4">
                  <button
                    type="button"
                    onClick={() => setDetailEntity({ type: 'item', data: item })}
                    className="flex-1 min-w-0 text-left flex items-center gap-1.5 group"
                    aria-label={t.playthrough.viewDetail}
                  >
                    <span className="text-sm text-ink truncate group-hover:text-accent transition-colors">{item.name}</span>
                    <span className="text-xs text-ink-2 shrink-0">{t.rarity[item.rarity as keyof typeof t.rarity] || item.rarity}</span>
                    <ChevronRight size={14} className="text-ink-2 shrink-0 ml-auto" aria-hidden="true" />
                  </button>
                  <button
                    disabled={restoringId !== null}
                    onClick={() => handleRestore('item', item._id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius)] bg-accent-soft px-3 py-2 text-xs font-sans font-medium text-accent transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    {t.playthrough.restore}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Special Items */}
        {archived.specialItems.length > 0 && (
          <div>
            <h4 className="mb-2.5 font-display text-base text-ink">{t.characterPanel.specialItems}</h4>
            <div className="space-y-2">
              {archived.specialItems.map(si => (
                <div key={si._id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3.5 shadow-sm sm:p-4">
                  <button
                    type="button"
                    onClick={() => setDetailEntity({ type: 'special', data: si })}
                    className="flex-1 min-w-0 text-left flex items-center gap-1.5 group"
                    aria-label={t.playthrough.viewDetail}
                  >
                    <span className="text-sm text-ink truncate group-hover:text-accent transition-colors">{si.name}</span>
                    <span className="text-xs text-ink-2 shrink-0">{si.category}</span>
                    <span className="text-xs text-ink-2 shrink-0">({t.rarity[si.rarity as keyof typeof t.rarity] || si.rarity})</span>
                    <ChevronRight size={14} className="text-ink-2 shrink-0 ml-auto" aria-hidden="true" />
                  </button>
                  <button
                    disabled={restoringId !== null}
                    onClick={() => handleRestore('special-item', si._id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius)] bg-accent-soft px-3 py-2 text-xs font-sans font-medium text-accent transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    {t.playthrough.restore}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Locations */}
        {archived.locations.length > 0 && (
          <div>
            <h4 className="mb-2.5 font-display text-base text-ink">{t.characterPanel.locations}</h4>
            <div className="space-y-2">
              {archived.locations.map(loc => (
                <div key={loc._id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3.5 shadow-sm sm:p-4">
                  <div className="flex-1 min-w-0 text-left flex items-center gap-1.5">
                    <span className="text-sm text-ink truncate">{loc.name}</span>
                    <span className="text-xs text-ink-2 shrink-0">{t.playthrough.tiers[loc.tierType as keyof typeof t.playthrough.tiers] || loc.tierType}</span>
                  </div>
                  <button
                    disabled={restoringId !== null}
                    onClick={() => handleRestore('location', loc._id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius)] bg-accent-soft px-3 py-2 text-xs font-sans font-medium text-accent transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    {t.playthrough.restore}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Organizations */}
        {archived.organizations.length > 0 && (
          <div>
            <h4 className="mb-2.5 font-display text-base text-ink">{t.characterPanel.organizations}</h4>
            <div className="space-y-2">
              {archived.organizations.map(org => (
                <div key={org._id} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3.5 shadow-sm sm:p-4">
                  <button
                    type="button"
                    onClick={() => setDetailEntity({ type: 'organization', data: org })}
                    className="flex-1 min-w-0 text-left flex items-center gap-1.5 group"
                    aria-label={t.playthrough.viewDetail}
                  >
                    <span className="text-sm text-ink truncate group-hover:text-accent transition-colors">{org.name}</span>
                    <span className="text-xs text-ink-2 shrink-0">{org.type}</span>
                    <ChevronRight size={14} className="text-ink-2 shrink-0 ml-auto" aria-hidden="true" />
                  </button>
                  <button
                    disabled={restoringId !== null}
                    onClick={() => handleRestore('organization', org._id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius)] bg-accent-soft px-3 py-2 text-xs font-sans font-medium text-accent transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    {t.playthrough.restore}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}