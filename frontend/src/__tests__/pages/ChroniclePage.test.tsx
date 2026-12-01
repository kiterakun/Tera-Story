import { describe, expect, it, vi, beforeEach } from 'vitest';
import { axe } from 'vitest-axe';
import ChroniclePage from '../../pages/ChroniclePage';
import { renderWithRouter, screen } from '../test-utils';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ playthroughId: 'test-playthrough-123' }),
  };
});

vi.mock('../../hooks/useChronicle', () => ({
  useChronicle: vi.fn(),
}));

// The exporter and share dialog have their own suites; keep the page test
// focused on the timeline, context, and BE-03 honesty.
vi.mock('../../components/ExportMenu', () => ({ ExportMenu: () => <div /> }));
vi.mock('../../components/ShareDialog', () => ({ ShareDialog: () => null }));

import { useChronicle } from '../../hooks/useChronicle';

const mockChronicleData = {
  playthroughName: 'Test Adventure',
  worldId: 'world1',
  status: 'active',
  chronicle: {
    generatedAt: new Date().toISOString(),
    arcSummaries: [
      {
        arcId: 'arc1',
        title: 'The Beginning',
        summary: 'A journey starts',
        sceneCount: 3,
        keyScenes: [],
      },
    ],
    stats: {
      totalScenes: 3,
      totalChoices: 5,
      totalCombats: 1,
      totalPlayTimeMinutes: 60,
    },
  },
  completedAt: null,
};

const defaultMockReturn = {
  chronicle: null,
  isLoading: true,
  error: null,
  refetch: vi.fn(),
};

beforeEach(() => {
  vi.mocked(useChronicle).mockReturnValue({ ...defaultMockReturn, refetch: vi.fn() });
});

describe('ChroniclePage', () => {
  it('renders without crashing', () => {
    renderWithRouter(<ChroniclePage />);
    const skeletons = document.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('shows loading skeleton', () => {
    renderWithRouter(<ChroniclePage />);
    const skeletons = document.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it('shows chronicle data with arcs and stats when loaded', () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: mockChronicleData,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    expect(screen.getByText('Test Adventure')).toBeInTheDocument();
    expect(screen.getByText('Đang tiến hành')).toBeInTheDocument();
    expect(screen.getByText('Chia sẻ')).toBeInTheDocument();
    // Arc title and its index are separate labels in the new markup.
    expect(screen.getByText('The Beginning')).toBeInTheDocument();
    expect(screen.getByText('Arc 1')).toBeInTheDocument();
    expect(screen.getByText('A journey starts')).toBeInTheDocument();
    // Scene count badge
    expect(screen.getByText('3 cảnh')).toBeInTheDocument();
    // Stat labels
    expect(screen.getByText('Cảnh')).toBeInTheDocument();
    expect(screen.getByText('Lựa chọn')).toBeInTheDocument();
    expect(screen.getByText('Trận chiến')).toBeInTheDocument();
    expect(screen.getByText('Thời gian chơi')).toBeInTheDocument();
    // Unique stat values (5 and 60m are unambiguous)
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('60ph')).toBeInTheDocument();
  });

  it('shows empty state when no chronicle', () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: null,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    expect(screen.getByText('Hành trình của bạn đang bắt đầu...')).toBeInTheDocument();
    expect(screen.getByText('Hoàn thành các cảnh truyện để xem biên niên sử.')).toBeInTheDocument();
  });

  it('shows share button when chronicle is loaded', () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: mockChronicleData,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    const shareButton = screen.getByText('Chia sẻ');
    expect(shareButton).toBeInTheDocument();
    expect(shareButton.closest('button')).not.toBeNull();
  });

  it('names the playthrough it belongs to and links back to its reader', () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: mockChronicleData,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    // context strip + reader link use the route param, never a bare "/".
    expect(screen.getByText('Đang trong lượt chơi')).toBeInTheDocument();
    const back = screen.getByRole('link', { name: /Tiếp tục đọc/ });
    expect(back).toHaveAttribute('href', '/play/test-playthrough-123');
  });

  it('shows "updating" instead of a false 0 scene count (BE-03)', () => {
    const zeroScene = {
      ...mockChronicleData,
      chronicle: {
        ...mockChronicleData.chronicle,
        arcSummaries: [
          {
            arcId: 'arc1',
            title: 'The Beginning',
            summary: 'A journey starts',
            // Backend query bug (BE-03) returns this for every arc.
            sceneCount: 0,
            keyScenes: [],
          },
        ],
      },
    };
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: zeroScene,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    expect(screen.getByText(/đang cập nhật/)).toBeInTheDocument();
    // No "0 cảnh" — the count is not trustworthy, so it is not printed.
    expect(screen.queryByText('0 cảnh')).not.toBeInTheDocument();
    // The user is told why.
    expect(screen.getByText(/dữ liệu mới nhất máy chủ ghi được/)).toBeInTheDocument();
  });

  it('renders dashes, not zeros, for missing stats', () => {
    const partial = {
      ...mockChronicleData,
      chronicle: {
        ...mockChronicleData.chronicle,
        stats: {
          totalScenes: undefined,
          totalChoices: undefined,
          totalCombats: undefined,
          totalPlayTimeMinutes: undefined,
        },
      },
    };
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: partial,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    const dashes = screen.getAllByText('—');
    expect(dashes.length).toBe(4);
  });

  it('separates "no chronicle" from "chronicle without arcs"', () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: {
        ...mockChronicleData,
        chronicle: { ...mockChronicleData.chronicle, arcSummaries: [] },
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    expect(screen.getByText('Chưa có tóm tắt arc nào.')).toBeInTheDocument();
    // Not the "you have not played" hint.
    expect(screen.queryByText('Hoàn thành các cảnh truyện để xem biên niên sử.')).not.toBeInTheDocument();
  });

  it('shows the error state with a retry, not the empty state', () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: null,
      isLoading: false,
      error: 'Failed to load chronicle',
      refetch: vi.fn(),
    });

    renderWithRouter(<ChroniclePage />);

    expect(screen.getByText('Failed to load chronicle')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thử lại/ })).toBeInTheDocument();
    // Not the "you have not played" heading.
    expect(screen.queryByText('Hành trình của bạn đang bắt đầu...')).not.toBeInTheDocument();
  });

  it('has no axe violations when loaded', async () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: mockChronicleData,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    const { container } = renderWithRouter(<ChroniclePage />);

    expect((await axe(container)).violations).toEqual([]);
  });

  it('has no axe violations in the no-arcs state', async () => {
    vi.mocked(useChronicle).mockReturnValue({
      chronicle: { ...mockChronicleData, chronicle: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    const { container } = renderWithRouter(<ChroniclePage />);

    expect((await axe(container)).violations).toEqual([]);
  });
});