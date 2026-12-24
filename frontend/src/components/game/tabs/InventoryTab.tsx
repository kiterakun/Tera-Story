import type { Dispatch, SetStateAction } from 'react';
import type { Item, SpecialItem } from '../../../services/playthroughApi';
import type { EntityData } from '../../EntityDetailModal';
import type { useTranslation } from '../../../i18n';
import { ItemCard, AbilityCard } from '../../../design-system';

interface InventoryTabProps {
  sortedItems: Item[];
  sortedSpecialItems: SpecialItem[];
  setDetailEntity: Dispatch<SetStateAction<EntityData | null>>;
  t: ReturnType<typeof useTranslation>;
}

export function InventoryTab({ sortedItems, sortedSpecialItems, setDetailEntity, t }: InventoryTabProps) {
  if (sortedItems.length === 0 && sortedSpecialItems.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-14 text-center">
        <p className="font-display text-base text-ink-2">{t.characterPanel.noItems}</p>
      </div>
    );
  }

  // Group special items by category (preserving the incoming order).
  const grouped: Record<string, SpecialItem[]> = {};
  sortedSpecialItems.forEach((si) => {
    const cat = si.category || '';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat]!.push(si);
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Regular items — the protagonist's possessions */}
      {sortedItems.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2.5">
            <h4 className="font-display text-lg text-ink">{t.characterPanel.items}</h4>
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-sans font-medium text-accent tabular-nums">{sortedItems.length}</span>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
            {sortedItems.map((item) => (
              <ItemCard
                key={item._id}
                item={item}
                rarityLabel={t.rarity[item.rarity as keyof typeof t.rarity] || item.rarity}
                onOpen={() => setDetailEntity({ type: 'item', data: item })}
                className="h-32 overflow-hidden"
              />
            ))}
          </div>
        </section>
      )}

      {/* Special items — the protagonist's own abilities/techniques */}
      {sortedSpecialItems.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2.5">
            <h4 className="font-display text-lg text-ink">{t.characterPanel.specialItems}</h4>
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-sans font-medium text-accent tabular-nums">{sortedSpecialItems.length}</span>
          </div>
          <div className="space-y-5">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <h5 className="mb-2.5 inline-flex rounded-full bg-accent-soft px-3 py-1 font-sans text-[11px] font-medium uppercase tracking-wider text-accent">{category || t.characterPanel.otherCategory}</h5>
                <div className="space-y-2.5">
                  {items.map((si) => (
                    <AbilityCard
                      key={si._id}
                      ability={si}
                      rarityLabel={t.rarity[si.rarity as keyof typeof t.rarity] || si.rarity}
                      onOpen={() => setDetailEntity({ type: 'special', data: si })}
                      className="h-32 overflow-hidden bg-bg/50"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
