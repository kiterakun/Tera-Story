import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { PlaythroughMapView } from '../../../components/map/PlaythroughMapView';
import type { Location } from '../../../services/mapApi';

const hoisted = vi.hoisted(() => ({
  fetchTravelOptions: vi.fn().mockResolvedValue({
    currentLocation: { _id: 'l1' },
    destinations: [
      { _id: 'l2', name: 'Hành lang gỗ', type: 'dungeon', status: 'known' },
      { _id: 'l3', name: 'Giếng cũ', type: 'town', status: 'visited' },
    ],
  }),
}));

vi.mock('../../../services/mapApi', () => ({
  getWorldMap: vi.fn().mockResolvedValue({ continents: [], regions: [] }),
  getTravelOptions: hoisted.fetchTravelOptions,
}));

const store = vi.hoisted(() => ({ world: { _id: 'w1', locationResourceTemplates: [] as unknown[] } }));

vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: (selector: (s: typeof store) => unknown) => selector(store),
}));

vi.mock('../../../hooks/useMap', () => ({
  useMap: () => ({
    currentContext: {
      location: {
        _id: 'l1',
        name: 'Bậc thềm đền',
        description: 'Ba bậc đá, một vết khắc mờ.',
        type: 'ruin',
        status: 'visited',
        regionId: 'r1',
        connectedLocations: ['l2', 'l3'],
        dynamicStats: [],
      },
      region: null,
      continent: null,
      connectedLocations: [],
    },
    playthroughLocations: [
      {
        _id: 'l1',
        name: 'Bậc thềm đền',
        description: 'Ba bậc đá.',
        type: 'ruin',
        status: 'visited',
        regionId: 'r1',
        region: { _id: 'r1', name: 'Silverleaf', continentId: 'c1', dangerLevel: 3 },
        connectedLocations: [],
        dynamicStats: [],
      },
    ] as Location[],
    isLoading: false,
    error: null,
    fetchCurrentLocation: vi.fn(),
    fetchAllLocations: vi.fn(),
    fetchTravelOptions: hoisted.fetchTravelOptions,
  }),
}));

function renderMap(entry = '/playthroughs/p1/map') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/playthroughs/:playthroughId/map" element={<PlaythroughMapView playthroughId="p1" />} />
        <Route path="/worlds/:worldId/map" element={<PlaythroughMapView playthroughId="p1" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PlaythroughMapView — playthrough map', () => {
  it('renders the current location and the playthrough-map label', () => {
    renderMap();
    // The H1 is the map label itself, so a viewer can always tell which of
    // the two map surfaces they are on (W4-S01 must-do c).
    expect(screen.getByRole('heading', { level: 1, name: /Bản đồ lượt chơi/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Vị trí Hiện tại' })).toBeInTheDocument();
    // The current location appears both as the card title and in its own
    // heading region, so use getAllByText to avoid a duplicate-match error.
    expect(screen.getAllByText('Bậc thềm đền').length).toBeGreaterThan(0);
  });

  it('calls fetchTravelOptions and lists the destinations that become travel choices', async () => {
    renderMap();
    expect(await screen.findByText('Hành lang gỗ')).toBeInTheDocument();
    expect(screen.getByText('Giếng cũ')).toBeInTheDocument();
    expect(hoisted.fetchTravelOptions).toHaveBeenCalledWith('w1', 'l1', 'p1');
  });

  it('links back to the world when the route carries a worldId', () => {
    renderMap('/worlds/w1/map');
    const back = screen.getByRole('link', { name: /Quay lại chi tiết thế giới/ });
    expect(back).toHaveAttribute('href', '/worlds/w1');
  });

  it('has no axe violations with locations + destinations rendered', async () => {
    const { container } = renderMap();
    await screen.findByText('Hành lang gỗ');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});