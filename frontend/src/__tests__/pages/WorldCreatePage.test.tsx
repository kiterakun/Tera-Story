import { describe, expect, it, vi } from 'vitest';
import WorldCreatePage from '../../pages/WorldCreatePage';
import { renderWithRouter, screen, within } from '../test-utils';

vi.mock('../../lib/toast', () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('../../services/supportApi', () => ({
  generateWorld: vi.fn(),
}));

vi.mock('../../stores/worldStore', () => ({
  useWorldStore: vi.fn(() => ({
    worlds: [],
    currentWorld: null,
    currentWorldTemplates: [],
    isLoading: false,
    fetchWorlds: vi.fn(),
    fetchWorld: vi.fn(),
    createFromTemplate: vi.fn(),
    createWorld: vi.fn().mockResolvedValue({ world: null, mapData: null }),
    updateWorld: vi.fn(),
    deleteWorld: vi.fn(),
  })),
}));

// The draft banner only appears when a draft was persisted; keep it off so
// the wizard itself is what these tests exercise.
vi.mock('../../stores/draftStore', () => ({
  useDraftStore: vi.fn((selector: (s: unknown) => unknown) =>
    selector({
      world: null,
      setWorld: vi.fn(),
      clearWorld: vi.fn(),
      character: null,
      setCharacter: vi.fn(),
      clearCharacter: vi.fn(),
      choice: {},
      setChoice: vi.fn(),
      clearChoice: vi.fn(),
      listAll: () => [],
    }),
  ),
}));

vi.mock('../../stores/settingsStore', () => {
  const state = { settings: { language: 'en' }, isLoading: false };

  return {
    useSettingsStore: vi.fn((selector) => selector(state)),
  };
});

describe('WorldCreatePage smoke test', () => {
  it('renders without crashing', () => {
    renderWithRouter(<WorldCreatePage />);

    expect(screen.getByText('Forge New World')).toBeInTheDocument();
  });
});

describe('WorldCreatePage wizard (W3-S04)', () => {
  it('starts on the basic step and shows the AI generator', () => {
    renderWithRouter(<WorldCreatePage />);
    expect(screen.getByLabelText(/World Name/)).toBeInTheDocument();
    // The AI generator lives on step 1 so a prompt can seed the whole wizard.
    expect(document.getElementById('ai-world-prompt')).toBeInTheDocument();
  });

  it('exposes every wizard step in the progress bar', () => {
    renderWithRouter(<WorldCreatePage />);
    const progress = screen.getByRole('list', { name: /progress/i });
    expect(progress).toBeInTheDocument();
    // 5 steps: basic, resources, special items, organizations, map.
    expect(within(progress).getAllByRole('button').length).toBeGreaterThanOrEqual(5);
  });

  it('offers a draft save action from the wizard', () => {
    renderWithRouter(<WorldCreatePage />);
    expect(screen.getByRole('button', { name: /Save draft/ })).toBeInTheDocument();
  });
});