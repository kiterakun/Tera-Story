import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InventoryTab } from '../../components/game/tabs/InventoryTab';
import type { useTranslation } from '../../i18n';

// Minimal translation stub covering only the keys InventoryTab reads.
const t = {
  characterPanel: {
    noItems: 'No items yet.',
    items: 'Items',
    specialItems: 'Special Items',
    otherCategory: 'Other',
  },
  rarity: { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' },
} as unknown as ReturnType<typeof useTranslation>;

const setDetailEntity = vi.fn();

const item = {
  _id: 'i1',
  name: 'Iron Sword',
  description: 'A plain blade',
  rarity: 'common' as const,
  status: 'active' as const,
  playthroughId: 'p1',
  properties: {},
  createdAt: '2026-01-01T00:00:00.000Z',
};

const special = {
  _id: 's1',
  name: 'Dragon Breath',
  description: 'A forbidden technique',
  category: 'Technique',
  rarity: 'rare' as const,
  status: 'active' as const,
  playthroughId: 'p1',
  customFields: {},
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('InventoryTab', () => {
  it('shows the empty state when there are no items or special items', () => {
    render(<InventoryTab sortedItems={[]} sortedSpecialItems={[]} setDetailEntity={setDetailEntity} t={t} />);
    expect(screen.getByText('No items yet.')).toBeInTheDocument();
  });

  it('renders items and special items in clearly separated sections', () => {
    render(
      <InventoryTab sortedItems={[item]} sortedSpecialItems={[special]} setDetailEntity={setDetailEntity} t={t} />,
    );
    expect(screen.getByText('Items')).toBeInTheDocument();
    expect(screen.getByText('Special Items')).toBeInTheDocument();
    expect(screen.getByText('Iron Sword')).toBeInTheDocument();
    expect(screen.getByText('Dragon Breath')).toBeInTheDocument();
    // Special items are grouped under their category (heading + card subtitle).
    expect(screen.getAllByText('Technique').length).toBeGreaterThan(0);
  });

  it('renders only the special-items section when there are no regular items', () => {
    render(<InventoryTab sortedItems={[]} sortedSpecialItems={[special]} setDetailEntity={setDetailEntity} t={t} />);
    expect(screen.queryByText('Items')).not.toBeInTheDocument();
    expect(screen.getByText('Special Items')).toBeInTheDocument();
    expect(screen.getByText('Dragon Breath')).toBeInTheDocument();
  });
});