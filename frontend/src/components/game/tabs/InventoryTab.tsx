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
      <div className="flex items-center justify-center h-48 text-ink-2/40">
        <p className="text-sm font-sans">{t.characterPanel.noItems}</p>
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
          <h4 className="text-xs text-ink-2/50 uppercase tracking-wider mb-2">{t.characterPanel.items}</h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
          <h4 className="text-xs text-ink-2/50 uppercase tracking-wider mb-2">{t.characterPanel.specialItems}</h4>
          <div className="space-y-4">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <h5 className="text-[11px] text-ink-2/40 uppercase tracking-wider mb-2">{category || t.characterPanel.otherCategory}</h5>
                <div className="space-y-2">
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