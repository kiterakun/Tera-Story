import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { axe } from 'vitest-axe';
import MapPage from '../../pages/MapPage';

/**
 * W4-S01 acceptance — MapPage renders the right surface per route and never
 * renders `null` (FE-12).
 */

vi.mock('../../components/map/WorldMapView', () => ({
  WorldMapView: ({ worldId }: { worldId: string }) => (
    <div data-testid="world-map-view">world map for {worldId}</div>
  ),
}));

vi.mock('../../components/map/PlaythroughMapView', () => ({
  PlaythroughMapView: ({ playthroughId }: { playthroughId: string }) => (
    <div data-testid="playthrough-map-view">playthrough map for {playthroughId}</div>
  ),
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/worlds/:worldId/map" element={<MapPage />} />
        <Route path="/playthroughs/:playthroughId/map" element={<MapPage />} />
        <Route path="*" element={<MapPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('MapPage — two surfaces, one route each', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the world map surface for /worlds/:worldId/map', () => {
    renderAt('/worlds/w1/map');
    expect(screen.getByTestId('world-map-view')).toHaveTextContent('world map for w1');
    expect(screen.queryByTestId('playthrough-map-view')).not.toBeInTheDocument();
  });

  it('renders the playthrough map surface for /playthroughs/:playthroughId/map', () => {
    renderAt('/playthroughs/p1/map');
    expect(screen.getByTestId('playthrough-map-view')).toHaveTextContent('playthrough map for p1');
    expect(screen.queryByTestId('world-map-view')).not.toBeInTheDocument();
  });

  it('shows a missing-context empty state instead of null when no id is present', () => {
    renderAt('/map');
    expect(screen.queryByTestId('world-map-view')).not.toBeInTheDocument();
    expect(screen.queryByTestId('playthrough-map-view')).not.toBeInTheDocument();
    // FE-12: the old page returned `null` and stranded the user.
    expect(screen.getByText(/Chưa chọn bản đồ/)).toBeInTheDocument();
  });

  it('links back to a real workspace from the missing-context state', () => {
    renderAt('/map');
    const link = screen.getByRole('link', { name: /Đến thế giới của tôi/ });
    expect(link).toHaveAttribute('href', '/worlds');
  });

  it('has no axe violations in the missing-context state', async () => {
    const { container } = renderAt('/map');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});