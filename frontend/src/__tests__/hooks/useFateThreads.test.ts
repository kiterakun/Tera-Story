import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useFateThreads } from '../../hooks/useFateThreads';

const hoisted = vi.hoisted(() => ({
  getThreads: vi.fn(),
  peekThread: vi.fn(),
}));

vi.mock('../../services/fateThreadsApi', () => ({
  getThreads: hoisted.getThreads,
  peekThread: hoisted.peekThread,
}));

vi.mock('../../stores/settingsStore', () => ({
  useSettingsStore: (selector: (s: { settings: { language: string } }) => unknown) =>
    selector({ settings: { language: 'vi' } }),
}));

const graph = {
  nodes: [
    {
      id: 'n0',
      chapterId: 'ch-0',
      chapterIndex: 0,
      arcId: 'arc-1',
      arcIndex: 0,
      title: 'Chương 1',
      summary: 'Mở đầu',
      isCurrentPath: true,
      depth: 0,
      isCompleted: true,
    },
  ],
  edges: [],
  metadata: {
    playthroughId: 'p1',
    totalChapters: 1,
    totalArcs: 1,
    currentChapterId: 'ch-0',
    totalGhostBranches: 0,
    totalPeekedGhosts: 0,
  },
};

describe('useFateThreads', () => {
  beforeEach(() => {
    hoisted.getThreads.mockReset();
    hoisted.peekThread.mockReset();
  });

  it('exposes phase=ready once the graph has nodes', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graph });
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.phase).toBe('ready'));
    expect(result.current.graph?.nodes).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it('exposes phase=no-data for a fresh playthrough (not an error)', async () => {
    hoisted.getThreads.mockResolvedValue({ data: { nodes: [], edges: [], metadata: graph.metadata } });
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.graph).not.toBeNull());
    expect(result.current.phase).toBe('no-data');
    expect(result.current.error).toBeNull();
  });

  it('exposes phase=error when the request fails', async () => {
    hoisted.getThreads.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.phase).toBe('error'));
    expect(result.current.error).toBeTruthy();
  });

  it('does not fetch when the playthroughId is missing', async () => {
    const { result } = renderHook(() => useFateThreads(undefined));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(hoisted.getThreads).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('no-data');
    expect(result.current.graph).toBeNull();
  });

  it('sends the chapter id + choice index through to peekThread', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graph });
    hoisted.peekThread.mockResolvedValue({
      data: { alternateDescription: 'Nhánh khác', choiceText: 'rẽ trái', newDepth: 2 },
    });
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.phase).toBe('ready'));

    await act(async () => {
      await result.current.peekGhostThread('ch-0', 2);
    });

    expect(hoisted.peekThread).toHaveBeenCalledWith('p1', 'ch-0', 2, 'vi');
    expect(result.current.peekResult?.alternateDescription).toBe('Nhánh khác');
    expect(result.current.peekError).toBeNull();
  });

  it('turns a failed peek into an empty branch message, not a hard error', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graph });
    hoisted.peekThread.mockRejectedValue(new Error('Cannot peek the chosen path'));
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.phase).toBe('ready'));

    await act(async () => {
      await result.current.peekGhostThread('ch-0', 0);
    });

    // The backend also rejects the walked path; treat it as "nothing to show"
    // so the reader is not shown a failure for a path they already know.
    expect(result.current.peekResult).toBeNull();
    expect(result.current.peekError).toBe('');
    expect(result.current.peekLoading).toBe(false);
  });

  it('clearPeek resets the peek result and error', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graph });
    hoisted.peekThread.mockResolvedValue({
      data: { alternateDescription: 'X', choiceText: 'y', newDepth: 1 },
    });
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.phase).toBe('ready'));
    await act(async () => {
      await result.current.peekGhostThread('ch-0', 0);
    });
    act(() => result.current.clearPeek());
    expect(result.current.peekResult).toBeNull();
    expect(result.current.peekError).toBeNull();
  });

  it('refetch re-requests the graph', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graph });
    const { result } = renderHook(() => useFateThreads('p1'));
    await waitFor(() => expect(result.current.phase).toBe('ready'));
    await act(async () => {
      await result.current.refetch();
    });
    expect(hoisted.getThreads).toHaveBeenCalledTimes(2);
  });
});