import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  getPlaythrough: vi.fn(),
  getMapTree: vi.fn(),
}));

vi.mock('../../services/playthroughApi', () => ({
  getPlaythrough: mocks.getPlaythrough,
}));

vi.mock('../../services/mapApi', () => ({
  getMapTree: mocks.getMapTree,
}));

// The xyflow canvas is replaced by a minimal stand-in that renders one
// button per node (masking undiscovered names, like the real card) and
// reports clicks through onSelectNode — page/modal wiring is what's tested.
vi.mock('../../components/map/MapTreeCanvas', async () => {
  const React = await import('react');
  interface MockNode {
    _id: string;
    name: string;
    status: string;
  }
  interface MockProps {
    nodes: MockNode[];
    currentNodeId: string | null;
    onSelectNode: (id: string | null) => void;
  }
  return {
    MapTreeCanvas: ({ nodes, currentNodeId, onSelectNode }: MockProps) =>
      React.createElement(
        'div',
        { 'data-testid': 'map-canvas' },
        nodes.map((n) => {
          const label = n.status === 'undiscovered' ? 'Unknown' : n.name;
          const full = n._id === currentNodeId ? `${label} (Current)` : label;
          return React.createElement(
            'button',
            { key: n._id, type: 'button', onClick: () => onSelectNode(n._id) },
            full,
          );
        }),
      ),
  };
});

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    map: {
      title: 'Location Journal',
      subtitle: 'Track your journey',
      backToStory: 'Back to story',
      currentBadge: 'Current',
      locationsCount: '{count} locations',
      noDiscovered: 'No locations discovered yet.',
      error: 'Failed to load locations',
      retry: 'Retry',
      loading: 'Loading...',
      status: {
        undiscovered: 'Unknown',
        known: 'Known',
        visited: 'Visited',
        cleared: 'Cleared',
        traveling: 'Traveling',
      },
      tree: {
        undiscoveredHint: 'Not discovered yet.',
        noDescription: 'No description.',
        path: 'Path',
        children: 'Places inside',
        connections: 'Connections',
        portals: 'Portals',
        locate: 'Locate',
        area: 'Area',
      },
      multiverse: {
        mandatory: 'Locked metrics',
        dynamicStats: 'Custom metrics',
      },
    },
    playthrough: {
      tiers: {
        multiverse: 'Multiverse',
        world: 'World',
        planet: 'Planet',
        'super-continent': 'Super-continent',
        region: 'Region',
        location: 'Location',
      },
      areaLabel: 'Area: {area} {unit}',
      traveling: 'Traveling',
      travelingTo: 'Traveling to {name}',
    },
  }),
}));

import PlayMapPage from '../../pages/PlayMapPage';

function mockLoadedTree() {
  mocks.getPlaythrough.mockResolvedValue({
    _id: 'p1',
    worldId: { _id: 'w1', name: 'World One' },
    currentNodeId: 'loc1',
  });
  mocks.getMapTree.mockResolvedValue({
    scale: 'planet',
    locked: false,
    nodes: [
      { _id: 'planet1', parentId: null, tierType: 'planet', name: 'Terra', status: 'known', description: 'A world.', area: 510, areaUnit: 'km²' },
      { _id: 'loc1', parentId: 'planet1', tierType: 'location', name: 'Harbor Town', status: 'visited', description: 'A busy port.', dynamicStats: [{ k: 'Population', v: 1200, t: 'number' }] },
      { _id: 'loc2', parentId: 'planet1', tierType: 'location', name: 'Secret Cave', status: 'undiscovered' },
    ],
  });
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/playthroughs/p1/map']}>
      <Routes>
        <Route path="/playthroughs/:playthroughId/map" element={<PlayMapPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PlayMapPage', () => {
  it('renders the tree overview with current badge and hides undiscovered names', async () => {
    mockLoadedTree();
    renderPage();

    expect(await screen.findByTestId('map-canvas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Harbor Town/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Current/ })).toBeInTheDocument();
    // Undiscovered place names must not leak.
    expect(screen.queryByText('Secret Cave')).not.toBeInTheDocument();
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);

    await waitFor(() => {
      expect(mocks.getMapTree).toHaveBeenCalledWith('w1', 'p1');
    });
  });

  it('opens the detail modal for a discovered node without leaking undiscovered details', async () => {
    mockLoadedTree();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Harbor Town/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('A busy port.')).toBeInTheDocument();
    expect(within(dialog).getByText('Population')).toBeInTheDocument();
    expect(within(dialog).queryByText('Secret Cave')).not.toBeInTheDocument();
  });

  it('opens only the generic hint for an undiscovered node', async () => {
    mockLoadedTree();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Unknown' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Not discovered yet.')).toBeInTheDocument();
    expect(screen.queryByText('Secret Cave')).not.toBeInTheDocument();
  });
});
