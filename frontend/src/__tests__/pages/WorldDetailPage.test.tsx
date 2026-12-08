import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { render, screen, waitFor, within } from '@testing-library/react';
import WorldDetailPage from '../../pages/WorldDetailPage';

vi.mock('../../lib/toast', () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

const { listPlaythroughsMock, listCharactersMock, listOrganizationsMock, updateWorldMock, useWorldStore, getMapTreeMock, createPlaythroughMock } = vi.hoisted(() => ({
  listPlaythroughsMock: vi.fn(async (...args: unknown[]) => { void args; return [] as Array<Record<string, unknown>>; }),
  listCharactersMock: vi.fn(async (...args: unknown[]) => { void args; return [] as Array<Record<string, unknown>>; }),
  listOrganizationsMock: vi.fn(async (...args: unknown[]) => { void args; return [] as Array<Record<string, unknown>>; }),
  updateWorldMock: vi.fn(async (...args: unknown[]) => { void args; return {} as Record<string, unknown>; }),
  useWorldStore: vi.fn(),
  getMapTreeMock: vi.fn(async (...args: unknown[]) => { void args; return { scale: 'world', nodes: [] } as Record<string, unknown>; }),
  createPlaythroughMock: vi.fn(async (...args: unknown[]) => { void args; return { _id: 'pt-new' } as Record<string, unknown>; }),
}));

vi.mock('../../services/worldApi', () => ({
  updateWorld: (...args: unknown[]) => updateWorldMock(...args),
}));

vi.mock('../../stores/worldStore', () => ({
  useWorldStore,
}));

vi.mock('../../services/playthroughApi', () => ({
  listPlaythroughs: (...args: unknown[]) => listPlaythroughsMock(...args),
  createPlaythrough: (...args: unknown[]) => createPlaythroughMock(...args),
  deletePlaythrough: vi.fn(),
  listCharacters: (...args: unknown[]) => listCharactersMock(...args),
}));

vi.mock('../../services/mapApi', () => ({
  getMapTree: (...args: unknown[]) => getMapTreeMock(...args),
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

/** Stand-in for the AppHeader segment tab: same-page hash navigation. */
function HashNavButton() {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate('/worlds/world-1#section-playthroughs')}>
      go to playthroughs section
    </button>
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
    getMapTreeMock.mockResolvedValue({ scale: 'world', nodes: [] });
    createPlaythroughMock.mockResolvedValue({ _id: 'pt-new' });
    setWorld(true);
  });

  it('renders stacked overview + playthroughs sections (no in-page tablist)', () => {
    renderWorldDetail();

    // Stacked sections anchored for the shell segment links; no tablist.
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(document.getElementById('section-overview')).not.toBeNull();
    expect(document.getElementById('section-playthroughs')).not.toBeNull();
  });

  it('scrolls to the playthroughs section when the hash changes (segment tab click)', async () => {
    // Regression: React Router pushState never triggers the browser's native
    // anchor jump, so without the page's hash effect the segment tab only
    // highlighted and the viewport stayed on the overview.
    let scrolledId = '';
    const scrollSpy = vi.fn(function (this: Element) { scrolledId = this.id; });
    Element.prototype.scrollIntoView = scrollSpy;
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/worlds/world-1']}>
        <Routes>
          <Route
            path="/worlds/:id"
            element={(
              <>
                <HashNavButton />
                <WorldDetailPage />
              </>
            )}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(scrollSpy).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'go to playthroughs section' }));

    await waitFor(() => expect(scrollSpy).toHaveBeenCalled());
    expect(scrolledId).toBe('section-playthroughs');
  });

  it('scrolls to the hashed section on deep-link arrival', async () => {
    let scrolledId = '';
    const scrollSpy = vi.fn(function (this: Element) { scrolledId = this.id; });
    Element.prototype.scrollIntoView = scrollSpy;

    renderWorldDetail('/worlds/world-1', 'section-playthroughs');

    await waitFor(() => expect(scrollSpy).toHaveBeenCalled());
    expect(scrolledId).toBe('section-playthroughs');
  });

  it('shows only world-level data on the overview panel (no playthrough tools)', () => {
    renderWorldDetail();

    // Overview may show resource templates + regions; it must never surface
    // playthrough-only tools (inventory / echoes / combat / archive).
    expect(screen.getAllByText(/Resource Templates/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/inventory/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/echo/i)).not.toBeInTheDocument();
  });

  it('does not duplicate the world map entry in-page (the shell segment owns it)', () => {
    renderWorldDetail('/worlds/world-1', 'section-worldMap');

    expect(screen.queryByRole('link', { name: /Open world map/i })).not.toBeInTheDocument();
  });

  it('never fetches playthrough-scoped characters or organizations on the world page', () => {
    // Clear call history accumulated by earlier tests in this file so the
    // assertion below measures this render only.
    listCharactersMock.mockClear();
    listOrganizationsMock.mockClear();

    renderWorldDetail();

    // Characters and organizations live inside a playthrough; the world page
    // must not sweep every playthrough for them (no tabs, no requests).
    expect(listCharactersMock).not.toHaveBeenCalled();
    expect(listOrganizationsMock).not.toHaveBeenCalled();
  });

  it('keeps the playthrough list under the playthroughs section', async () => {
    listPlaythroughsMock.mockResolvedValue([
      { _id: 'pt-1', name: 'Adventure One', status: 'active', createdAt: '2026-01-01T00:00:00.000Z' },
    ]);

    renderWorldDetail();

    await waitFor(() => {
      expect(listPlaythroughsMock).toHaveBeenCalledWith('world-1');
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /Adventure One/ })).toBeInTheDocument();
    });
  });

  it('opens the create-playthrough modal with labelled fields and defaults the spawn picker to the safest branch', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    const regionMandatory = (dangerLevel: number) => ({ terrainType: 'Hills', dangerLevel, resources: [], controllingFaction: '' });
    getMapTreeMock.mockResolvedValue({
      scale: 'world',
      nodes: [
        { _id: 'root', parentId: null, tierType: 'world', name: 'Aether', mandatory: {} },
        { _id: 'ember', parentId: 'root', tierType: 'planet', name: 'Ember Prime', mandatory: {} },
        { _id: 'verdant', parentId: 'root', tierType: 'planet', name: 'Verdant Prime', mandatory: {} },
        { _id: 'ashlands', parentId: 'ember', tierType: 'region', name: 'Ashlands', mandatory: regionMandatory(9) },
        { _id: 'meadowlands', parentId: 'verdant', tierType: 'region', name: 'Meadowlands', mandatory: regionMandatory(2) },
      ],
    });

    renderWorldDetail();
    await user.click(screen.getByRole('button', { name: /Start Journey/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText(/Playthrough Name/)).toBeInTheDocument();

    // Picker lists direct children of the root; default = branch holding the safest region.
    const spawnSelect = await screen.findByLabelText(/Starting area/);
    await waitFor(() => {
      expect(spawnSelect).toHaveValue('verdant');
    });

    await user.type(screen.getByLabelText(/Playthrough Name/), 'Branch Run');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(createPlaythroughMock).toHaveBeenCalledWith('world-1', 'Branch Run', undefined, 'verdant');
    });
  });

  it('opens the edit-world modal with labelled fields', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();

    renderWorldDetail();
    await user.click(screen.getByRole('button', { name: /Edit World Info/i }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByLabelText(/World Name/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Genre/)).toBeInTheDocument();
  });

  it('disables the edit-world button while the world has playthroughs', async () => {
    listPlaythroughsMock.mockResolvedValue([
      { _id: 'pt-1', name: 'Adventure One', status: 'active', createdAt: '2026-01-01T00:00:00.000Z' },
    ]);

    renderWorldDetail();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Edit World Info/i })).toBeDisabled();
    });
  });
});