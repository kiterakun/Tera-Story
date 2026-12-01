import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import WorldDetailPage from '../../pages/WorldDetailPage';

vi.mock('../../lib/toast', () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

const { listPlaythroughsMock, listCharactersMock, listOrganizationsMock, useWorldStore } = vi.hoisted(() => ({
  listPlaythroughsMock: vi.fn(async () => [] as Array<Record<string, unknown>>),
  listCharactersMock: vi.fn(async () => [] as Array<Record<string, unknown>>),
  listOrganizationsMock: vi.fn(async () => [] as Array<Record<string, unknown>>),
  useWorldStore: vi.fn(),
}));

vi.mock('../../stores/worldStore', () => ({
  useWorldStore,
}));

vi.mock('../../services/playthroughApi', () => ({
  listPlaythroughs: (...args: unknown[]) => listPlaythroughsMock(...args),
  createPlaythrough: vi.fn(),
  deletePlaythrough: vi.fn(),
  listCharacters: (...args: unknown[]) => listCharactersMock(...args),
}));

vi.mock('../../services/organizationApi', () => ({
  listOrganizations: (...args: unknown[]) => listOrganizationsMock(...args),
}));

const world = {
  _id: 'world-1',
  name: 'Vùng đất sau sương',
  description: 'Một vùng biển thấp.',
  genre: 'fantasy',
  imageUrl: '',
  createdAt: '2026-01-01T00:00:00.000Z',
  resourceTemplates: [{ _id: 'r1', key: 'HP', type: 'pool', defaultValue: 80, max: 100, min: 0 }],
};

function setWorld(loaded: boolean) {
  useWorldStore.mockReturnValue({
    worlds: loaded ? [world] : [],
    currentWorld: loaded ? world : null,
    currentWorldTemplates: [],
    isLoading: false,
    fetchWorlds: vi.fn(),
    fetchWorld: vi.fn().mockResolvedValue(undefined),
    createFromTemplate: vi.fn(),
    createWorld: vi.fn(),
    updateWorld: vi.fn(),
    deleteWorld: vi.fn(),
  });
}

vi.mock('../../services/mapApi', () => ({
  getWorldMap: vi.fn().mockResolvedValue({
    _id: 'map-1',
    worldId: 'world-1',
    continents: [{ _id: 'c1', name: 'Lục địa Chìm', regions: [{ _id: 'r1', name: 'Bờ Thấp', terrainType: 'coast', dangerLevel: 1 }] }],
  }),
}));

vi.mock('../../stores/settingsStore', () => {
  const state = { settings: { language: 'en' }, isLoading: false };

  return {
    useSettingsStore: vi.fn((selector) => selector(state)),
  };
});

/** `useParams` only resolves inside a matching <Route>, so the page is
 *  mounted the same way App.tsx mounts it: under `/worlds/:id`. */
function renderWorldDetail(entry = '/worlds/world-1', hash = '') {
  return render(
    <MemoryRouter initialEntries={[hash ? `${entry}#${hash}` : entry]}>
      <Routes>
        <Route path="/worlds/:id" element={<WorldDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('WorldDetailPage smoke test', () => {
  beforeEach(() => {
    listPlaythroughsMock.mockResolvedValue([]);
    setWorld(false);
  });

  it('renders without crashing', () => {
    renderWorldDetail();

    expect(screen.getByText('World not found')).toBeInTheDocument();
  });
});

describe('WorldDetailPage world-scoped tabs (W3-S03)', () => {
  beforeEach(() => {
    listPlaythroughsMock.mockResolvedValue([]);
    listCharactersMock.mockResolvedValue([]);
    listOrganizationsMock.mockResolvedValue([]);
    setWorld(true);
  });

  it('renders the five world tabs and defaults to overview', () => {
    renderWorldDetail();

    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBe(5);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'World map' })).toBeInTheDocument();
  });

  it('shows only world-level data on the overview panel (no playthrough tools)', () => {
    renderWorldDetail();

    // Overview may show resource templates + regions; it must never surface
    // playthrough-only tools (inventory / echoes / combat / archive).
    expect(screen.getByText('Resource Templates')).toBeInTheDocument();
    expect(screen.queryByText(/inventory/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/echo/i)).not.toBeInTheDocument();
  });

  it('labels the world map link "World map" so it never reads as the playthrough map', () => {
    renderWorldDetail('/worlds/world-1', 'section-worldMap');

    // The URL hash selects the panel, proving the shell tab now works.
    const mapTab = document.getElementById('world-tab-worldMap');
    expect(mapTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('link', { name: /Open world map/i })).toHaveAttribute(
      'href',
      '/worlds/world-1/map',
    );
  });

  it('fetches characters for the playthroughs of this world when the tab opens', async () => {
    listPlaythroughsMock.mockResolvedValue([
      { _id: 'pt-1', name: 'Adventure One', status: 'active', createdAt: '2026-01-01T00:00:00.000Z' },
    ]);
    listCharactersMock.mockResolvedValue([
      { _id: 'ch-1', name: 'Lan', role: 'npc' },
      { _id: 'ch-2', name: 'Keeper', role: 'protagonist' },
    ]);
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();

    renderWorldDetail();
    await user.click(screen.getByRole('tab', { name: 'Characters' }));

    await waitFor(() => {
      expect(listPlaythroughsMock).toHaveBeenCalledWith('world-1');
    });
    expect(listCharactersMock).toHaveBeenCalledWith('pt-1');
    expect(screen.getByText('Lan')).toBeInTheDocument();
    expect(screen.getByText('2 characters')).toBeInTheDocument();
  });

  it('aggregates organizations across playthroughs and tags the source', async () => {
    listPlaythroughsMock.mockResolvedValue([
      { _id: 'pt-1', name: 'Adventure One', status: 'active', createdAt: '2026-01-01T00:00:00.000Z' },
    ]);
    listOrganizationsMock.mockResolvedValue([
      { _id: 'org-1', name: 'Nhóm giữ đèn', description: '12 thành viên', status: 'active' },
    ]);
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();

    renderWorldDetail();
    await user.click(screen.getByRole('tab', { name: 'Organizations' }));

    await waitFor(() => {
      expect(screen.getByText('Nhóm giữ đèn')).toBeInTheDocument();
    });
    expect(listOrganizationsMock).toHaveBeenCalledWith('world-1', 'pt-1');
    expect(screen.getByRole('link', { name: 'Adventure One' })).toHaveAttribute(
      'href',
      '/worlds/world-1/playthroughs/pt-1',
    );
  });

  it('does not fetch playthrough-scoped entities until the tab is opened', () => {
    // Clear call history accumulated by earlier tests in this file so the
    // assertion below measures this render only.
    listCharactersMock.mockClear();
    listOrganizationsMock.mockClear();

    renderWorldDetail();

    // Overview alone must not trigger a character/organization sweep: the
    // world can hold many playthroughs and the requests are not needed yet.
    expect(listCharactersMock).not.toHaveBeenCalled();
    expect(listOrganizationsMock).not.toHaveBeenCalled();
  });

  it('keeps the playthrough list under the playthroughs tab', async () => {
    listPlaythroughsMock.mockResolvedValue([
      { _id: 'pt-1', name: 'Adventure One', status: 'active', createdAt: '2026-01-01T00:00:00.000Z' },
    ]);
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();

    renderWorldDetail();

    // The tablist is a single landmark; scope the click to it so a second
    // copy of the tab rendered by a hidden panel cannot be picked instead.
    const tablist = screen.getAllByRole('tablist', { name: /World workspace/i })[0];
    await user.click(within(tablist).getByRole('tab', { name: 'Playthroughs' }));

    await waitFor(() => {
      expect(listPlaythroughsMock).toHaveBeenCalledWith('world-1');
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Adventure One/ })).toBeInTheDocument();
    });
  });

  it('opens the create-playthrough modal with labelled fields', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();

    renderWorldDetail();
    await user.click(screen.getByRole('tab', { name: 'Playthroughs' }));
    await user.click(screen.getByRole('button', { name: /Start Journey/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText(/Playthrough Name/)).toBeInTheDocument();
  });
});