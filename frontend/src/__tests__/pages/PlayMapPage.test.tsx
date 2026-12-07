import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
    },
  }),
}));

import PlayMapPage from '../../pages/PlayMapPage';

describe('PlayMapPage', () => {
  it('renders the playthrough-scoped tree with current badge and hides undiscovered names', async () => {
    mocks.getPlaythrough.mockResolvedValue({
      _id: 'p1',
      worldId: { _id: 'w1', name: 'World One' },
      currentNodeId: 'loc1',
    });
    mocks.getMapTree.mockResolvedValue({
      scale: 'planet',
      nodes: [
        { _id: 'planet1', parentId: null, tierType: 'planet', name: 'Terra', status: 'known' },
        { _id: 'loc1', parentId: 'planet1', tierType: 'location', name: 'Harbor Town', status: 'visited', description: 'A busy port.' },
        { _id: 'loc2', parentId: 'planet1', tierType: 'location', name: 'Secret Cave', status: 'undiscovered' },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/playthroughs/p1/map']}>
        <Routes>
          <Route path="/playthroughs/:playthroughId/map" element={<PlayMapPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Harbor Town')).toBeInTheDocument();
    expect(screen.getByText('Current')).toBeInTheDocument();
    // Undiscovered place names must not leak.
    expect(screen.queryByText('Secret Cave')).not.toBeInTheDocument();
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);

    await waitFor(() => {
      expect(mocks.getMapTree).toHaveBeenCalledWith('w1', 'p1');
    });
  });
});
