import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SharePage from '../../pages/SharePage';
import { Layout } from '../../components/Layout/Layout';
import { fetchSharedSnapshot } from '../../services/shareApi';

vi.mock('../../services/shareApi', () => ({ fetchSharedSnapshot: vi.fn() }));

const snapshot = {
  name: 'The Long Road',
  worldName: 'After the Fog',
  worldId: 'world-1',
  status: 'active' as const,
  completedAt: null,
  chapters: [{ index: 0, title: 'Chapter 1', content: 'Lan stepped into the fog.' }],
  owner: { username: 'lan' },
  sharedAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2099-01-01T00:00:00.000Z',
};

function renderPage(token = 'abcdefghijklmnopqrstuvwxyz012345') {
  return render(
    <MemoryRouter initialEntries={[`/share/${token}`]}>
      <Routes>
        <Route path="/share" element={<Layout><SharePage /></Layout>} />
        <Route path="/share/:token" element={<Layout><SharePage /></Layout>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('SharePage public snapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads a token without auth and renders read-only prose with expiry and privacy copy', async () => {
    vi.mocked(fetchSharedSnapshot).mockResolvedValue(snapshot);
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'The Long Road', level: 1 })).toBeInTheDocument();
    expect(fetchSharedSnapshot).toHaveBeenCalledWith('abcdefghijklmnopqrstuvwxyz012345', expect.any(AbortSignal));
    expect(screen.getByText(/hết hạn sau 30 ngày/i)).toBeInTheDocument();
    expect(screen.getByText(/chỉ ẩn tên và avatar/i)).toBeInTheDocument();
    expect(screen.getByText('Lan stepped into the fog.')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /điều hướng chính|main navigation/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /đăng xuất/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /tạo thế giới/i }).length).toBeGreaterThan(0);
    expect((await axe(container)).violations).toEqual([]);
  });

  it('shows loading status while the request is pending', () => {
    vi.mocked(fetchSharedSnapshot).mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải truyện được chia sẻ');
  });

  it('shows a recoverable unavailable state when the link fails', async () => {
    vi.mocked(fetchSharedSnapshot).mockRejectedValue(new Error('expired'));
    renderPage();
    const alert = await screen.findByText('Liên kết này có thể đã hết hạn hoặc bị gỡ.');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Liên kết không khả dụng');
    fireEvent.click(screen.getByRole('button', { name: /thử lại/i }));
    await waitFor(() => expect(fetchSharedSnapshot).toHaveBeenCalledTimes(2));
  });

  it('does not fetch when the route token is missing', async () => {
    render(
      <MemoryRouter initialEntries={['/share/']}>
        <Routes><Route path="/share" element={<Layout><SharePage /></Layout>} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Liên kết chia sẻ chưa đầy đủ.');
    expect(fetchSharedSnapshot).not.toHaveBeenCalled();
  });

  it('renders a distinct empty state for a snapshot without chapters', async () => {
    vi.mocked(fetchSharedSnapshot).mockResolvedValue({ ...snapshot, chapters: [] });
    const { container } = renderPage();
    expect(await screen.findByRole('heading', { name: /chưa có chương/i })).toBeInTheDocument();
    expect((await axe(container)).violations).toEqual([]);
  });
});
