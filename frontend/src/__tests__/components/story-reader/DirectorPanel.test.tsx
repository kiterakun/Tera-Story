import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DirectorPanel } from '../../../components/story-reader/DirectorPanel';
import { api } from '../../../services/api';

vi.mock('../../../services/api', () => ({
  api: { get: vi.fn(), put: vi.fn() },
}));

// Minimal typed view of the mocked axios methods (avoids `as any`).
type MockFn = ReturnType<typeof vi.fn>;
const mockedGet = api.get as unknown as MockFn;
const mockedPut = api.put as unknown as MockFn;

function ok(director: unknown) {
  return { data: { status: 'success', data: { director } } };
}

describe('DirectorPanel', () => {
  it('renders segmented controls from fetched director (no sliders)', async () => {
    mockedGet.mockResolvedValueOnce(ok({ tone: 'whimsical', pacing: 'fast', narrativeStyle: 'deep' }));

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
  });

  it('falls back to defaults when the envelope is not success', async () => {
    mockedGet.mockResolvedValueOnce({ data: { status: 'error' } } as never);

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
  });

  it('reset button restores defaults', async () => {
    mockedGet.mockResolvedValueOnce(ok({ tone: 'serious', pacing: 'fast', narrativeStyle: 'deep' }));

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
  });

  it('saves via the shared axios client (PUT)', async () => {
    mockedGet.mockResolvedValueOnce(ok({ tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' }));
    mockedPut.mockResolvedValueOnce(ok({ tone: 'whimsical', pacing: 'fast', narrativeStyle: 'deep' }));

    render(<DirectorPanel playthroughId="p1" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Hài hước/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Hài hước/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Lưu/i }));

    await waitFor(() => {
      expect(mockedPut).toHaveBeenCalledWith(
        '/v1/playthroughs/p1/director',
        expect.objectContaining({ tone: 'whimsical' }),
      );
    });
  });
});