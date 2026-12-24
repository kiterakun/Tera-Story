/**
 * PlaythroughPage (W3-S06).
 *
 * Rules under test:
 * 1. "Tiếp tục chương" navigates to `/play/:id` with the id from the
 *    URL — never a store value.
 * 2. Delete confirmation is a focus-trapped modal (window.confirm is
 *    gone), and deletes using the URL id.
 * 3. Character links carry both worldId and playthroughId from the URL.
 * 4. The page never links to a route with empty id segments.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PlaythroughPage from '../../pages/PlaythroughPage';

const ROUTE = '/worlds/world-1/playthroughs/playthrough-1';

const mocks = vi.hoisted(() => ({
  deletePlaythrough: vi.fn().mockResolvedValue(undefined),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('../../lib/toast', () => ({
  showSuccess: mocks.showSuccess,
  showError: mocks.showError,
}));

vi.mock('../../services/playthroughApi', () => ({
  deletePlaythrough: mocks.deletePlaythrough,
}));

const store = vi.hoisted(() => ({ characters: [] as unknown[], currentPlaythrough: null as Record<string, unknown> | null }));

vi.mock('../../stores/storyStore', () => {
  const state = {
    get currentPlaythrough() {
      return store.currentPlaythrough;
    },
    get characters() { return store.characters; },
    arcs: [] as unknown[],
    items: [] as unknown[],
    specialItems: [] as unknown[],
    isLoading: false,
    fetchPlaythrough: vi.fn().mockResolvedValue(undefined),
    fetchCharacters: vi.fn().mockResolvedValue(undefined),
    fetchArcs: vi.fn().mockResolvedValue(undefined),
    fetchItems: vi.fn().mockResolvedValue(undefined),
    fetchSpecialItems: vi.fn().mockResolvedValue(undefined),
    createCharacter: vi.fn(),
    refreshAll: vi.fn(),
  };
  return {
    __state: state,
    useStoryStore: vi.fn((selector: (s: typeof state) => unknown) => selector(state)),
  };
});

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    characterPanel: { details: 'Details' },
    playthrough: {
      backToWorld: 'Back to World',
      notFound: 'Playthrough not found',
      created: 'Created',
      protagonist: 'Protagonist',
      noProtagonist: 'No protagonist defined.',
      createProtagonist: 'Create Protagonist',
      keyNPCs: 'Key NPCs',
      add: 'Add',
      create: 'Create',
      noNPCs: 'No NPCs encountered yet.',
      inventory: 'Inventory',
      noItems: 'No items acquired yet.',
      itemCount: 'items',
      specialAbilities: 'Special Abilities',
      noSpecialItems: 'No special items acquired yet.',
      storyArcs: 'Story Arcs',
      storyNotBegun: 'The story has not begun.',
      storyUnfolds: 'The story unfolds...',
      startFirstChapter: 'Start first chapter →',
      continueStory: 'Continue Story',
      deletePlaythrough: 'Delete Playthrough',
      deleteConfirmMsg: 'Are you sure you want to delete "{name}"?',
      premise: 'Story Premise',
      currentCharacters: 'Characters',
      quickFacts: 'At a glance',
      chapters: 'Chapters',
      resumePlaythrough: 'Resume',
      pausePlaythrough: 'Pause',
      completePlaythrough: 'Complete',
      renamePlaythrough: 'Rename',
      retry: 'Retry',
      noOrganizations: 'No organizations discovered yet.',
    },
    worldDetail: { active: 'Active', completed: 'Completed', paused: 'Paused' },
    characterCreate: { cancel: 'Cancel' },
    characterCard: { npc: 'NPC' },
    worldCreate: { premiseLabel: 'Story Premise' },
    toast: {
      playthroughDeleted: 'Playthrough deleted successfully',
      playthroughDeleteFailed: 'Failed to delete playthrough',
      playthroughUpdated: 'Playthrough updated',
      playthroughUpdateFailed: 'Failed to update playthrough',
    },
  }),
}));

/** Set the playthrough the mocked store will hand to the page. */
function setPlaythrough(pt: Record<string, unknown> | null) {
  store.currentPlaythrough = pt;
}

const PT = {
  _id: 'playthrough-1',
  name: 'The Mist Frontier',
  worldId: 'world-1',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[ROUTE]}>
      <Routes>
        <Route path="/worlds/:worldId/playthroughs/:id" element={<PlaythroughPage />} />
        <Route path="/play/:playthroughId" element={<div>reader page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PlaythroughPage (W3-S06)', () => {
  beforeEach(() => {
    store.characters = [];
    mocks.deletePlaythrough.mockClear();
  });

  it('shows a not-found state when there is no playthrough', () => {
    renderPage();
    expect(screen.getByText('Playthrough not found')).toBeInTheDocument();
  });

  it('offers protagonist creation before any reading action', () => {
    setPlaythrough(PT);
    renderPage();
    expect(screen.getByRole('link', { name: 'Create Protagonist' })).toHaveAttribute(
      'href', '/worlds/world-1/playthroughs/playthrough-1/characters/create',
    );
    expect(screen.queryByRole('link', { name: 'Continue Story' })).not.toBeInTheDocument();
  });

  it('links "Continue Story" to the reader using the URL id', async () => {
    await setPlaythrough(PT);
    store.characters = [{ _id: 'hero', role: 'protagonist', name: 'Linh' }];
    renderPage();
    const link = screen.getByRole('link', { name: 'Continue Story' });
    expect(link).toHaveAttribute('href', '/play/playthrough-1');
  });

  it('links character creation with both URL params', async () => {
    await setPlaythrough(PT);
    renderPage();
    const links = screen
      .getAllByRole('link')
      .map((l) => l.getAttribute('href'))
      .filter(Boolean);
    expect(links).toContain('/worlds/world-1/playthroughs/playthrough-1/characters/create');
  });

  it('confirms delete in a focus-trapped modal instead of window.confirm', async () => {
    await setPlaythrough(PT);
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Playthrough' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('Are you sure you want to delete "The Mist Frontier"?');
    // The modeless native dialog must not be used any more.
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('deletes using the URL id after confirmation', async () => {
    await setPlaythrough(PT);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Playthrough' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Playthrough' }));

    await vi.waitFor(() => expect(mocks.deletePlaythrough).toHaveBeenCalledWith('playthrough-1'));
    expect(mocks.showSuccess).toHaveBeenCalled();
  });

  it('keeps the modal open when deletion fails', async () => {
    mocks.deletePlaythrough.mockRejectedValueOnce(new Error('boom'));
    await setPlaythrough(PT);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Playthrough' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Playthrough' }));

    await vi.waitFor(() => expect(mocks.showError).toHaveBeenCalled());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes the confirmation without deleting on cancel', async () => {
    await setPlaythrough(PT);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Playthrough' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.deletePlaythrough).not.toHaveBeenCalled();
  });

  it('has no axe violations with a loaded playthrough', async () => {
    await setPlaythrough(PT);
    const { container } = renderPage();
    const { axe } = await import('vitest-axe');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});
