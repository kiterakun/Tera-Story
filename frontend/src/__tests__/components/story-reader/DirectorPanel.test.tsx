import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DirectorPanel } from '../../../components/story-reader/DirectorPanel';

function mockFetchOnce(data: unknown, status = 200) {
  return vi.fn().mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  } as Response);
}

describe('DirectorPanel', () => {
  it('renders segmented controls from fetched director (no sliders)', async () => {
    const fetchSpy = mockFetchOnce({
      status: 'success',
      data: { director: { tone: 'whimsical', pacing: 'fast', narrativeStyle: 'deep' } },
    });
    vi.stubGlobal('fetch', fetchSpy);

    render(<DirectorPanel playthroughId="p1" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chiều sâu/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    expect(screen.getByRole('button', { name: /Hài hước/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /Nhanh/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // The old danger/romance/comedy sliders must be gone.
    expect(screen.queryByRole('slider')).toBeNull();

    vi.unstubAllGlobals();
  });

  it('falls back to defaults when fetch fails', async () => {
    const fetchSpy = mockFetchOnce({ status: 'error' });
    vi.stubGlobal('fetch', fetchSpy);

    render(<DirectorPanel playthroughId="p1" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Bình thường/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    // Default narrativeStyle and tone are both "balanced" (Cân bằng).
    const balancedButtons = screen.getAllByRole('button', { name: /Cân bằng/i });
    expect(balancedButtons).toHaveLength(2);
    for (const btn of balancedButtons) {
      expect(btn).toHaveAttribute('aria-pressed', 'true');
    }
    expect(screen.queryByRole('slider')).toBeNull();

    vi.unstubAllGlobals();
  });

  it('reset button restores defaults', async () => {
    const fetchSpy = mockFetchOnce({
      status: 'success',
      data: { director: { tone: 'serious', pacing: 'fast', narrativeStyle: 'deep' } },
    });
    vi.stubGlobal('fetch', fetchSpy);

    render(<DirectorPanel playthroughId="p1" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Chiều sâu/i })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    fireEvent.click(screen.getByRole('button', { name: /Khôi phục mặc định/i }));
    expect(screen.getByRole('button', { name: /Chiều sâu/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    vi.unstubAllGlobals();
  });
});