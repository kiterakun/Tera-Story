import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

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

// Stand-in for the xyflow canvas: one button per node, reporting selection
// and exposing the mask flag it was given (customiser must NOT mask).
vi.mock('../../../components/map/MapTreeCanvas', async () => {
  const React = await import('react');
  interface MockNode {
    _id: string;
    name: string;
  }
  interface MockProps {
    nodes: MockNode[];
    maskUndiscovered?: boolean;
    onSelectNode: (id: string | null) => void;
  }
  return {
    MapTreeCanvas: ({ nodes, maskUndiscovered, onSelectNode }: MockProps) =>
      React.createElement(
        'div',
        { 'data-testid': 'map-canvas', 'data-mask': String(maskUndiscovered) },
        nodes.map((n) =>
          React.createElement(
            'button',
            { key: n._id, type: 'button', onClick: () => onSelectNode(n._id) },
            n.name,
          ),
        ),
      ),
  };
});

vi.mock('../../../i18n', () => ({
  useTranslation: () => ({
    map: {
      loading: 'Loading...',
      fieldName: 'Name',
      areaLabel: 'Area',
      status: { undiscovered: 'Unknown', known: 'Known', visited: 'Visited', cleared: 'Cleared' },
      tree: {
        editNode: 'Edit place',
        saveChanges: 'Save changes',
        deleteConfirm: 'Delete this place?',
        cancel: 'Cancel',
        undiscoveredHint: 'Not discovered yet.',
        noDescription: 'No description.',
        path: 'Path',
        children: 'Places inside',
        connections: 'Connections',
        portals: 'Portals',
        locate: 'Locate on map',
        area: 'Area',
      },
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
        deleteSuccess: 'Deleted',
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
        newName: 'New place',
        updateFailed: 'Update failed.',
        deleteFailed: 'Delete failed.',
        createFailed: 'Create failed.',
        draftFailed: 'Draft failed.',
        applySuccess: 'Applied.',
        applyFailed: 'Apply failed.',
      },
    },
    playthrough: {
      tiers: { planet: 'Planet', region: 'Region', location: 'Location' },
      areaLabel: 'Area: {area} {unit}',
      traveling: 'Traveling',
      travelingTo: 'Traveling to {name}',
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
        status: 'undiscovered',
        dynamicStats: [],
        mandatory: {},
      },
    ],
  });
}

describe('MultiverseMapEditor (tree customiser)', () => {
  it('shows undiscovered nodes by their real name and opens the editor when unlocked', async () => {
    mockTree(false);
    render(<MultiverseMapEditor worldId="w1" scale="planet" />);

    const canvas = await screen.findByTestId('map-canvas');
    // Author view: no fog masking in the customiser.
    expect(canvas).toHaveAttribute('data-mask', 'false');
    expect(screen.getByText('AI draft assistant')).toBeInTheDocument();
    expect(screen.queryByText('This map is locked read-only.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Terra' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByDisplayValue('Terra')).not.toBeDisabled();
    expect(within(dialog).getByText('Save changes')).toBeInTheDocument();
  });

  it('is read-only once the world has a playthrough (locked=true): detail modal, no edit inputs', async () => {
    mockTree(true);
    render(<MultiverseMapEditor worldId="w1" scale="planet" />);

    await screen.findByTestId('map-canvas');
    expect(screen.getByText('This map is locked read-only.')).toBeInTheDocument();
    expect(screen.queryByText('AI draft assistant')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Terra' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('A world.')).toBeInTheDocument();
    // Read-only: no editable name input inside the dialog.
    expect(within(dialog).queryByDisplayValue('Terra')).not.toBeInTheDocument();
  });
});
