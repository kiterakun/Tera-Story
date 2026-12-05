import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { MemoryRouter } from 'react-router-dom';
import { MapLegend } from '../../../components/map/MapLegend';
import type { Location } from '../../../services/mapApi';

function loc(partial: Partial<Location> & Pick<Location, 'type' | 'status'>): Location {
  return {
    _id: Math.random().toString(36).slice(2),
    name: 'x',
    description: '',
    regionId: 'r1',
    discoveredAt: 0,
    connectedLocations: [],
    dynamicStats: [],
    ...partial,
  } as Location;
}

function renderLegend(locations: Location[]) {
  return render(
    <MemoryRouter>
      <MapLegend locations={locations} />
    </MemoryRouter>,
  );
}

describe('MapLegend — data-driven', () => {
  it('renders nothing when there are no locations', () => {
    const { container } = renderLegend([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('only lists the types and statuses actually present, with counts', () => {
    renderLegend([
      loc({ type: 'ruin', status: 'visited' }),
      loc({ type: 'ruin', status: 'known' }),
      loc({ type: 'town', status: 'visited' }),
    ]);

    // Present
    expect(screen.getByText('Tàn tích')).toBeInTheDocument();
    expect(screen.getByText('Thị trấn')).toBeInTheDocument();
    expect(screen.getByText('Đã ghé')).toBeInTheDocument();
    expect(screen.getByText('Đã biết')).toBeInTheDocument();
    // Absent types/statuses are not explained
    expect(screen.queryByText('Ngục tối')).not.toBeInTheDocument();
    expect(screen.queryByText('Thánh địa')).not.toBeInTheDocument();
    expect(screen.queryByText('Đã khám phá')).not.toBeInTheDocument();
    // Counts: 2 ruins, 2 visited
    const twos = screen.getAllByText('2');
    expect(twos.length).toBeGreaterThanOrEqual(2);
  });

  it('has no axe violations', async () => {
    const { container } = renderLegend([loc({ type: 'town', status: 'visited' })]);
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});