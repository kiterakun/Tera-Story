import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryInspector } from '../../../components/story-reader/MemoryInspector';
import { api } from '../../../services/api';

vi.mock('../../../services/api', () => ({
  api: { get: vi.fn() },
}));

const mockedGet = vi.mocked(api.get);

const SAMPLE = {
  status: 'success',
  data: {
    world: {
      name: 'Glass World',
      genre: 'fantasy',
      description: 'A realm of floating cities.',
      resourceTemplates: [{ key: 'HP', type: 'pool', displayFormat: '{v} HP' }],
      locationResourceTemplates: [],
    },
    premise: 'A hero rises.',
    directorSettings: null,
    arcs: [{ arcIndex: 0, title: 'Beginning', summary: 'The start.', status: 'active', chapterCount: 1 }],
    currentArc: { arcIndex: 0, title: 'Beginning', status: 'active' },
    chapters: [{ chapterIndex: 0, status: 'completed', contextTokens: 1234 }],
    characters: [
      { _id: 'c1', name: 'Alice', role: 'protagonist', status: 'active', dynamicStats: [{ k: 'HP', v: 80 }] },
    ],
    items: [{ _id: 'i1', name: 'Sword of Light', rarity: 'rare' }],
    specialItems: [{ _id: 's1', name: 'Ember', category: 'abilities' }],
    organizations: [{ _id: 'o1', name: 'Archivists', status: 'active' }],
    relationships: [{ characterA: 'Alice', characterB: 'Bob', type: 'ally', intensity: 50 }],
    consequences: [{ description: 'A storm is coming.', impact: 'major', tags: ['weather'], triggerChapterIndex: 0 }],
    currentLocation: { _id: 'l1', name: 'Glass Meridian', description: 'A floating city.' },
  },
};

describe('MemoryInspector', () => {
  it('renders the snapshot groups with counts', async () => {
    mockedGet.mockResolvedValueOnce({ data: SAMPLE } as never);

    render(<MemoryInspector playthroughId="p1" />);

    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });
    // Groups other than Characters are collapsed by default.
    // Open them to verify the second entity. (setup.ts defaults to VI.)
    const itemsBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Vật phẩm'));
    fireEvent.click(itemsBtn!);
    expect(screen.getByText('Sword of Light')).toBeInTheDocument();

    const siBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Vật phẩm đặc biệt'));
    fireEvent.click(siBtn!);
    expect(screen.getByText('Ember')).toBeInTheDocument();

    const orgBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Tổ Chức'));
    fireEvent.click(orgBtn!);
    expect(screen.getByText('Archivists')).toBeInTheDocument();

    // New sections: arcs, chapters, relationships, consequences, world.
    const arcsBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Hồi'));
    fireEvent.click(arcsBtn!);
    expect(screen.getByText(/Beginning/)).toBeInTheDocument();

    const chaptersBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Chương'));
    fireEvent.click(chaptersBtn!);
    expect(screen.getByText(/Chương 1/)).toBeInTheDocument();

    const relBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Quan hệ'));
    fireEvent.click(relBtn!);
    expect(screen.getByText(/Alice ↔ Bob/)).toBeInTheDocument();

    const locBtn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith('Vị trí Hiện tại'));
    fireEvent.click(locBtn!);
    expect(screen.getByText('Glass Meridian')).toBeInTheDocument();

    // Verify counts are shown in group labels (parenthetical numbers).
    expect(screen.getAllByText('(1)').length).toBeGreaterThanOrEqual(1);
  });

  it('shows the error state when the response envelope is malformed', async () => {
    mockedGet.mockResolvedValueOnce({ data: { status: 'error' } } as never);

    render(<MemoryInspector playthroughId="p1" />);
    await waitFor(() => {
      expect(screen.getByText(/Không tải được bộ nhớ/i)).toBeInTheDocument();
    });
  });
});
