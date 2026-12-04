import { Heart, Network, Package, Skull, Sparkles, UserRound, Users } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import type { EntityData } from './EntityDetailModal';
import type { Character, Item, Relationship, SpecialItem } from '../services/playthroughApi';
import { useTranslation } from '../i18n';
import { getImageUrl } from '../utils/url';
import type { ResourceTemplate } from '@/types/entities';
import { DynamicStatList } from './DynamicStatDisplay';
import { rarityText } from '../design-system/colors';
import { cn } from '../design-system';

type RpgTab = 'stats' | 'inventory' | 'relations';

interface RPGPanelProps {
  rpgTab: RpgTab;
  setRpgTab: Dispatch<SetStateAction<RpgTab>>;
  tabLabels: Record<RpgTab, string>;
  protagonist: Character | null;
  sortedNpcs: Character[];
  sortedItems: Item[];
  sortedSpecialItems: SpecialItem[];
  characters: Character[];
  relationships: Relationship[];
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  setIsRelationshipModalOpen: Dispatch<SetStateAction<boolean>>;
  isRelationshipModalOpen: boolean;
  t: ReturnType<typeof useTranslation>;
  resourceTemplates?: ResourceTemplate[];
}

const STATUS_BADGE: Record<string, string> = {
  dead: 'bg-danger/10 text-danger',
  injured: 'bg-warning-soft text-warning',
  destroyed: 'bg-danger/10 text-danger',
  consumed: 'bg-warning-soft text-warning',
  sealed: 'bg-danger/10 text-danger',
};

export default function RPGPanel({
  rpgTab,
  setRpgTab,
  tabLabels,
  protagonist,
  sortedNpcs,
  sortedItems,
  sortedSpecialItems,
  characters,
  relationships,
  setDetailEntity,
  setIsRelationshipModalOpen,
  isRelationshipModalOpen,
  t,
  resourceTemplates,
}: RPGPanelProps) {
  void isRelationshipModalOpen;

  const npcs = characters.filter(c => c.role === 'npc');

  const statusBadge = (status?: string | null) =>
    status ? STATUS_BADGE[status] ?? 'bg-surface-2 text-ink-2' : '';

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Tabs */}
      <div className="flex border-b border-line mb-4 shrink-0">
        {(['stats', 'inventory'] as const).map(tab => (
          <button
            key={tab}
            type="button"
            onClick={() => setRpgTab(tab)}
            className={cn(
              'flex-1 min-h-[44px] py-2.5 text-xs font-medium uppercase tracking-wider transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              rpgTab === tab
                ? 'text-accent border-b-2 border-accent'
                : 'text-ink-2 hover:text-ink',
            )}
          >
            {tabLabels[tab]}
          </button>
        ))}
      </div>

      {/* Stats Tab */}
      {rpgTab === 'stats' && (
        <div className="space-y-5 overflow-y-auto flex-1">
          {protagonist && (
            <div>
              <button type="button" onClick={() => setDetailEntity({ type: 'character', data: protagonist })} className="flex items-center gap-3 mb-3 w-full text-left hover:bg-surface-2 rounded-xl p-1.5 -m-1.5 transition-colors cursor-pointer">
                {protagonist.imageUrl ? (
                  <img src={getImageUrl(protagonist.imageUrl)} alt={protagonist.name} className="w-12 h-12 rounded-xl object-cover border-2 border-accent/30" />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-surface-2 border border-line flex items-center justify-center"><UserRound size={20} className="text-ink-2" /></div>
                )}
                <div>
                  <h4 className="font-display text-sm text-ink">{protagonist.name}</h4>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-accent uppercase tracking-wide font-medium">{t.characterPanel.protagonist}</span>
                    {protagonist.status && protagonist.status !== 'active' && (
                      <span className={cn('text-[9px] px-1 py-0.5 rounded font-medium', statusBadge(protagonist.status))}>{t.entityStatus[protagonist.status]}</span>
                    )}
                  </div>
                </div>
              </button>
              <div className="space-y-1.5">
                <DynamicStatList stats={protagonist.dynamicStats} templates={resourceTemplates} compact />
              </div>
            </div>
          )}

          {npcs.length > 0 && (
            <div>
              <h4 className="font-display text-xs text-ink-2 uppercase tracking-wider mb-2">{t.characterPanel.storyCharacters}</h4>
              <div className="space-y-1">
                {sortedNpcs.map(npc => {
                  const isInactive = npc.status && npc.status !== 'active';
                  return (
                    <button key={npc._id} type="button" onClick={() => setDetailEntity({ type: 'character', data: npc })} className={cn('flex items-center gap-2.5 p-2 rounded-xl hover:bg-surface-2 transition-colors w-full text-left cursor-pointer', isInactive && 'opacity-50')}>
                      {npc.imageUrl ? (
                        <img src={getImageUrl(npc.imageUrl)} alt={npc.name} className={cn('w-9 h-9 rounded-lg object-cover border border-line', npc.status === 'dead' && 'grayscale')} />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-surface-2 border border-line flex items-center justify-center">
                          {npc.status === 'dead' ? <Skull size={14} className="text-danger/60" /> : <Users size={14} className="text-ink-2" />}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className={cn('text-sm truncate', npc.status === 'dead' ? 'text-ink-2 line-through' : 'text-ink')}>{npc.name}</p>
                          {isInactive && (
                            <span className={cn('text-[9px] px-1 py-0.5 rounded font-medium shrink-0', statusBadge(npc.status))}>{t.entityStatus[npc.status]}</span>
                          )}
                        </div>
                        <p className="text-ink-2 text-xs truncate">{npc.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!protagonist && npcs.length === 0 && (
            <p className="text-ink-2 text-sm italic">{t.characterPanel.noCharacters}</p>
          )}
        </div>
      )}

      {/* Inventory Tab — items + special items (both belong to the protagonist) */}
      {rpgTab === 'inventory' && (
        <div className="space-y-4 overflow-y-auto flex-1">
          {sortedItems.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs text-ink-2/50 uppercase tracking-wider px-1">{t.characterPanel.items}</h4>
              {sortedItems.map(item => {
                const isInactive = item.status && item.status !== 'active';
                return (
                  <button key={item._id} type="button" onClick={() => setDetailEntity({ type: 'item', data: item })} className={cn('bg-surface-2 border border-line rounded-xl p-3 w-full text-left hover:border-accent/40 transition-colors cursor-pointer', isInactive && 'opacity-50')}>
                    <div className="flex items-start gap-2.5">
                      {item.imageUrl ? (
                        <img src={getImageUrl(item.imageUrl)} alt={item.name} className={cn('w-9 h-9 rounded-lg object-cover border border-line shrink-0', isInactive && 'grayscale')} />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center shrink-0"><Package size={14} className="text-ink-2" /></div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className={cn('text-sm font-medium truncate', isInactive ? 'text-ink-2 line-through' : 'text-ink')}>{item.name}</p>
                          {isInactive && (
                            <span className={cn('text-[9px] px-1 py-0.5 rounded font-medium shrink-0', statusBadge(item.status))}>{t.entityStatus[item.status]}</span>
                          )}
                        </div>
                        <span className={cn('text-[10px] uppercase tracking-wide font-medium', rarityText(item.rarity))}>{t.rarity[item.rarity]}</span>
                      </div>
                    </div>
                    <p className="text-ink-2 text-xs mt-1.5 line-clamp-2">{item.description}</p>
                  </button>
                );
              })}
            </div>
          )}

          {sortedSpecialItems.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs text-ink-2/50 uppercase tracking-wider px-1">{t.characterPanel.specialItems}</h4>
              {sortedSpecialItems.map(si => {
                const isInactive = si.status && si.status !== 'active';
                return (
                  <button key={si._id} type="button" onClick={() => setDetailEntity({ type: 'special', data: si })} className={cn('bg-surface-2 border border-line rounded-xl p-3 w-full text-left hover:border-accent/40 transition-colors cursor-pointer', isInactive && 'opacity-50')}>
                    <div className="flex items-start gap-2.5">
                      {si.imageUrl ? (
                        <img src={getImageUrl(si.imageUrl)} alt={si.name} className={cn('w-9 h-9 rounded-lg object-cover border border-line shrink-0', isInactive && 'grayscale')} />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-accent-soft border border-accent/20 flex items-center justify-center shrink-0"><Sparkles size={14} className="text-accent/60" /></div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className={cn('text-sm font-medium truncate', isInactive ? 'text-ink-2 line-through' : 'text-ink')}>{si.name}</p>
                          {isInactive && (
                            <span className={cn('text-[9px] px-1 py-0.5 rounded font-medium shrink-0', statusBadge(si.status))}>{t.entityStatus[si.status]}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] text-accent bg-accent-soft px-1.5 py-0.5 rounded">{si.category}</span>
                          <span className={cn('text-[10px] uppercase tracking-wide font-medium', rarityText(si.rarity))}>{t.rarity[si.rarity]}</span>
                        </div>
                      </div>
                    </div>
                    <p className="text-ink-2 text-xs mt-1.5 line-clamp-2">{si.description}</p>
                  </button>
                );
              })}
            </div>
          )}

          {sortedItems.length === 0 && sortedSpecialItems.length === 0 && (
            <p className="text-ink-2 text-sm italic">{t.characterPanel.noItems}</p>
          )}
        </div>
      )}

      {/* Relationships Tab */}
      {rpgTab === 'relations' && (
        <div className="space-y-3 overflow-y-auto flex-1 custom-scrollbar">
          <div className="flex justify-between items-center px-1 mb-1">
            <span className="text-xs text-ink-2 uppercase tracking-wider font-semibold">{t.characterPanel.connections}</span>
            {relationships.length > 0 && (
              <button
                type="button"
                onClick={() => setIsRelationshipModalOpen(true)}
                className="flex items-center gap-1.5 min-h-[32px] text-[10px] bg-accent-soft text-accent hover:bg-accent/20 px-2 py-1 rounded border border-accent/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Network size={12} />
                {t.characterPanel.viewWeb}
              </button>
            )}
          </div>
          {relationships.length > 0 ? relationships.map(rel => {
            const typeColors: Record<string, string> = {
              ally: 'text-success bg-success-soft',
              enemy: 'text-danger bg-danger/10',
              romantic: 'text-highlight bg-highlight-soft',
              mentor: 'text-info bg-info-soft',
              rival: 'text-warning bg-warning-soft',
              neutral: 'text-ink-2 bg-surface-2',
              family: 'text-accent bg-accent-soft',
            };
            const color = typeColors[rel.type] || typeColors.neutral;
            return (
              <div key={rel._id} className="bg-surface-2 border border-line rounded-xl p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Heart size={12} className="text-highlight/60" />
                  <span className="text-sm text-ink font-medium">{rel.characterA.name}</span>
                  <span className="text-ink-2 text-xs">↔</span>
                  <span className="text-sm text-ink font-medium">{rel.characterB.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn('text-[10px] px-1.5 py-0.5 rounded font-medium', color)}>
                    {(t.relationship as Record<string, string>)[rel.type] || rel.type}
                  </span>
                  <div className="flex-1 h-1 bg-surface rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent/60 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, rel.intensity * 10))}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-ink-2 tabular-nums">{rel.intensity}/10</span>
                </div>
              </div>
            );
          }) : (
            <p className="text-ink-2 text-sm italic">{t.storyReader.noRelationships}</p>
          )}
        </div>
      )}
    </div>
  );
}