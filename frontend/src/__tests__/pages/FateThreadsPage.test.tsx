import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { axe } from 'vitest-axe';
import FateThreadsPage from '../../pages/FateThreadsPage';

/**
 * W4-S02 acceptance — FateThreadsPage in both states.
 *
 * The brief requires the page to work "khi có playthroughId và khi thiếu".
 * Without a `playthroughId` the page must NOT look like an error: the
 * playthrough simply has no data yet, so the empty state reads as
 * "chưa đủ dữ liệu" with a route back to a real workspace.
 */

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

const graphWithChapters = {
  nodes: [
    {
      id: 'n0',
      chapterId: 'ch-0',
      chapterIndex: 0,
      arcId: 'arc-1',
      arcIndex: 0,
      title: 'Bậc thềm đền',
      summary: 'Ba bậc đá, một vết khắc mờ.',
      isCurrentPath: true,
      depth: 0,
      isCompleted: true,
    },
    {
      id: 'n1',
      chapterId: 'ch-1',
      chapterIndex: 1,
      arcId: 'arc-1',
      arcIndex: 0,
      title: 'Hành lang gỗ',
      summary: 'Ván gỗ kẽn cứng dưới chân.',
      isCurrentPath: true,
      depth: 1,
      isCompleted: true,
    },
  ],
  edges: [
    { from: 'n0', to: 'n1', choiceText: 'Đi tiếp', choiceType: 'continue', isChosen: true, arcIndex: 0 },
    { from: 'n0', to: 'ghost-n0-1', choiceText: 'Quay lại cổng', choiceType: 'new_arc', isChosen: false, arcIndex: 0 },
  ],
  metadata: {
    playthroughId: 'p1',
    totalChapters: 2,
    totalArcs: 1,
    currentChapterId: 'ch-1',
    totalGhostBranches: 1,
    totalPeekedGhosts: 0,
  },
};

/** The empty graph the backend returns (200) for a fresh playthrough. */
const emptyGraph = { nodes: [], edges: [], metadata: { ...graphWithChapters.metadata, totalChapters: 0 } };

function renderPageAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/play/:playthroughId/threads" element={<FateThreadsPage />} />
        <Route path="/threads" element={<FateThreadsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('FateThreadsPage', () => {
  beforeEach(() => {
    hoisted.getThreads.mockReset();
    hoisted.peekThread.mockReset();
    hoisted.peekThread.mockResolvedValue({ data: { alternateDescription: 'Một cánh cổng khác mở ra.', choiceText: 'Quay lại cổng', newDepth: 2 } });
  });

  it('renders the graph and opens chapter detail on node click', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graphWithChapters });
    renderPageAt('/play/p1/threads');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Bản Đồ Định Mệnh');

    // Clicking a node opens the detail drawer with the chapter's real title.
    const node = document.querySelector('[data-node]')!;
    fireEvent.click(node);
    const drawer = await screen.findByRole('dialog');
    // The title appears in both the drawer heading and the SVG node card.
    expect(within(drawer).getAllByText('Bậc thềm đền').length).toBeGreaterThan(0);
  });

  it('shows the not-enough-data empty state (not an error) for a fresh playthrough', async () => {
    hoisted.getThreads.mockResolvedValue({ data: emptyGraph });
    renderPageAt('/play/p1/threads');

    // Must read as "chưa đủ dữ liệu", not a failure.
    expect(await screen.findByText('Chưa có chapter nào trong Bản Đồ Định Mệnh.')).toBeInTheDocument();
    expect(screen.queryByText(/Tải.*thất bại|Failed to load/i)).not.toBeInTheDocument();
  });

  it('offers a real route back to the reader from the empty state', async () => {
    hoisted.getThreads.mockResolvedValue({ data: emptyGraph });
    renderPageAt('/play/p1/threads');
    const back = await screen.findByRole('link', { name: /Về màn hình đọc/ });
    expect(back).toHaveAttribute('href', '/play/p1');
  });

  it('renders a missing-context state when no playthroughId is in the URL', async () => {
    // The route still mounts, but the page must not pretend to have data.
    hoisted.getThreads.mockResolvedValue({ data: emptyGraph });
    renderPageAt('/threads');
    expect(await screen.findByText('Chưa có chapter nào trong Bản Đồ Định Mệnh.')).toBeInTheDocument();
  });

  it('peeks a ghost branch using the real chapter id and choice index', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graphWithChapters });
    renderPageAt('/play/p1/threads');
    await screen.findByRole('heading', { level: 1 });

    // Ghost edges render a dashed stub; the chosen edge has no hit area, so
    // the second [data-edge] group is the clickable ghost branch.
    const edgeGroups = document.querySelectorAll('[data-edge]');
    expect(edgeGroups.length).toBe(2);
    const ghostLine = edgeGroups[1]!.querySelector('line')!;
    fireEvent.click(ghostLine);

    await waitFor(() =>
      expect(hoisted.peekThread).toHaveBeenCalledWith('p1', 'ch-0', 1, 'vi'),
    );
    // The peek modal shows the alternate description once resolved.
    expect(await screen.findByText('Một cánh cổng khác mở ra.')).toBeInTheDocument();
  });

  it('closes the peek modal on ESC (focus trap + keyboard dismiss)', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graphWithChapters });
    renderPageAt('/play/p1/threads');
    await screen.findByRole('heading', { level: 1 });

    const edgeGroups = document.querySelectorAll('[data-edge]');
    fireEvent.click(edgeGroups[1]!.querySelector('line')!);
    const modal = await screen.findByRole('dialog');
    expect(modal).toHaveAttribute('aria-modal', 'true');

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Nếu bạn chọn khác/ })).not.toBeInTheDocument());
  });

  it('has no axe violations with chapters rendered', async () => {
    hoisted.getThreads.mockResolvedValue({ data: graphWithChapters });
    const { container } = renderPageAt('/play/p1/threads');
    await screen.findByRole('heading', { level: 1 });
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });

  it('has no axe violations in the empty state', async () => {
    hoisted.getThreads.mockResolvedValue({ data: emptyGraph });
    const { container } = renderPageAt('/play/p1/threads');
    await screen.findByText('Chưa có chapter nào trong Bản Đồ Định Mệnh.');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});