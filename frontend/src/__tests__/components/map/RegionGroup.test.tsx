import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RegionGroup } from '../../../components/map/RegionGroup';

const locations = [
  { _id: 'l1', name: 'Hollow Keep', description: 'x', type: 'dungeon' as const, status: 'known', regionId: 'r1', discoveredAt: 0, connectedLocations: [], dynamicStats: [], playthroughId: 'p1' },
  { _id: 'l2', name: 'Greenhold', description: 'y', type: 'town' as const, status: 'visited', regionId: 'r1', discoveredAt: 0, connectedLocations: [], dynamicStats: [], playthroughId: 'p1' },
];

describe('RegionGroup', () => {
  it('renders region name and a location count', () => {
    render(<RegionGroup regionName="North" continentName="Eldoria" locations={locations} />);
    expect(screen.getByText('North')).toBeInTheDocument();
    expect(screen.getByText('(Eldoria)')).toBeInTheDocument();
    expect(screen.getByText('Hollow Keep')).toBeInTheDocument();
    expect(screen.getByText('Greenhold')).toBeInTheDocument();
  });

  it('invokes onToggleLocation with the location id', () => {
    const onToggleLocation = vi.fn();
    render(<RegionGroup regionName="North" locations={locations} onToggleLocation={onToggleLocation} />);
    fireEvent.click(screen.getByText('Hollow Keep').closest('[role="button"]')!);
    expect(onToggleLocation).toHaveBeenCalledWith('l1');
  });
});
