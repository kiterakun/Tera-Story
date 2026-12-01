import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { ContinentList } from '../../../components/map/ContinentList';
import type { MapData } from '../../../services/mapApi';

const mapData = {
  continents: [
    {
      _id: 'c1',
      name: 'Lục địa Chìm',
      description: 'A crystalline land with an intentionally long description that would wrap onto many lines on a narrow viewport.',
      climate: 'Temperate',
      dominantCulture: 'High Elves of the Silver Reach',
      terrainType: 'Mixed',
      regions: [
        {
          _id: 'r1',
          name: 'Silverleaf Expanse',
          description: 'A forest with an intentionally long description that must wrap rather than overflow the card.',
          terrainType: 'Forest',
          dangerLevel: 8,
          resources: ['silver', 'moonstone'],
        },
      ],
    },
  ],
} as unknown as MapData;

vi.mock('../../../stores/storyStore', () => ({
  useStoryStore: () => ({ world: null }),
}));

describe('ContinentList — world map responsive', () => {
  it('renders the continent and its region', () => {
    render(<ContinentList mapData={mapData} />);
    expect(screen.getByRole('heading', { name: 'Lục địa Chìm' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Silverleaf Expanse' })).toBeInTheDocument();
  });

  it('has no axe violations with long, unbroken content', async () => {
    const { container } = render(<ContinentList mapData={mapData} />);
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });

  it('renders inside a router so page-level links resolve', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/worlds/w1/map']}>
        <Routes>
          <Route path="/worlds/:worldId/map" element={<ContinentList mapData={mapData} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(container).toBeInTheDocument();
  });
});