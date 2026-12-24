import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DiscoverPage from '../../pages/DiscoverPage';

const listMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    worlds: [
      {
        _id: 'w1',
        name: 'Eldoria',
        description: 'A bright realm',
        genre: 'fantasy',
        createdAt: new Date().toISOString(),
      },
    ],
    total: 1,
    page: 1,
    totalPages: 1,
  }),
);

vi.mock('../../services/discoverApi', () => ({
  listPublicWorlds: listMock,
}));

// test-setup forces 'tera-lang' = 'vi'.
describe('DiscoverPage', () => {
  it('lists public worlds and links into a world', async () => {
    render(
      <MemoryRouter>
        <DiscoverPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Eldoria' })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Eldoria/ });
    expect(link).toHaveAttribute('href', '/discover/worlds/w1');
    await waitFor(() => expect(listMock).toHaveBeenCalled());
  });

  it('shows an empty state when there are no worlds', async () => {
    listMock.mockResolvedValueOnce({ worlds: [], total: 0, page: 1, totalPages: 1 });
    render(
      <MemoryRouter>
        <DiscoverPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Không tìm thấy thế giới')).toBeInTheDocument();
  });
});
