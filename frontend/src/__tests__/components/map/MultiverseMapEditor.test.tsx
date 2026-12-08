import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  getMapTree: vi.fn(),
}));

vi.mock('../../../services/mapApi', () => ({
  getMapTree: mocks.getMapTree,
  createMapNode: vi.fn(),
  updateMapNode: vi.fn(),
  deleteMapNode: vi.fn(),
  generateMapDraft: vi.fn(),
  MAP_SCALE_TIERS: { planet: ['planet', 'region', 'location'] },
}));

vi.mock('../../../i18n', () => ({
  useTranslation: () => ({
    map: {
      loading: 'Loading...',
      multiverse: {
        title: 'Multi-tier map · scale {scale}',
        reload: 'Reload',
        loadFailed: 'Could not load the map tree.',
        status: 'Status: {status}',
        mandatory: 'Locked metrics',
        dynamicStats: 'Custom metrics',
        statKey: 'key',
        statValue: 'value',
        addStat: '+ metric',
        removeStat: 'Remove',
        addChild: '+ child',
        delete: 'Delete',
        descriptionPlaceholder: 'Description',
        lockedNotice: 'This map is locked read-only.',
        aiDraftTitle: 'AI draft assistant',
        aiDraftPlaceholder: 'Hint for the AI',
        generate: 'Generate draft',
        generating: 'Generating…',
        draftPreview: 'Draft: {count} root node(s).',
        apply: 'Apply to tree',
        applying: 'Applying…',
        discard: 'Discard',
        empty: 'No nodes yet.',
        createRoot: '+ Create root node',
      },
    },
    playthrough: {
      tiers: { planet: 'Planet', region: 'Region', location: 'Location' },
    },
  }),
}));

import { MultiverseMapEditor } from '../../../components/map/MultiverseMapEditor';

function mockTree(locked: boolean) {
  mocks.getMapTree.mockResolvedValue({
    scale: 'planet',
    locked,
    nodes: [
      {
        _id: 'planet1',
        worldId: 'w1',
        parentId: null,
        level: 2,
        tierType: 'planet',
        name: 'Terra',
        description: 'A world.',
        pos: { x: 0.5, y: 0.5 },
        status: 'known',
        dynamicStats: [],
        mandatory: {},
      },
    ],
  });
}

describe('MultiverseMapEditor lock state', () => {
  it('is editable before any playthrough exists (locked=false)', async () => {
    mockTree(false);
    render(<MultiverseMapEditor worldId="w1" scale="planet" />);

    const nameInput = await screen.findByDisplayValue('Terra');
    expect(nameInput).not.toBeDisabled();
    expect(screen.getByText('AI draft assistant')).toBeInTheDocument();
    expect(screen.queryByText('This map is locked read-only.')).not.toBeInTheDocument();
  });

  it('becomes read-only once the world has a playthrough (locked=true)', async () => {
    mockTree(true);
    render(<MultiverseMapEditor worldId="w1" scale="planet" />);

    const nameInput = await screen.findByDisplayValue('Terra');
    expect(nameInput).toBeDisabled();
    expect(screen.getByText('This map is locked read-only.')).toBeInTheDocument();
    // AI creation surface hidden entirely; mutation buttons disabled.
    expect(screen.queryByText('AI draft assistant')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });
});
