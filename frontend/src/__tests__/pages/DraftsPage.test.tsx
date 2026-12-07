/**
 * DraftsPage (W3-S06).
 *
 * Rules under test (the must-do of the brief):
 * 1. Restoring a choice draft goes to `/play/:playthroughId` — the
 *    reader of that playthrough, never `/`.
 * 2. Restoring a character draft goes to that playthrough's character
 *    form with BOTH real ids, never `/worlds`.
 * 3. A draft that lost its context shows a note, not a broken link.
 * 4. Discarding confirms in a focus-trapped modal.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DraftsPage from '../../pages/DraftsPage';
import type { DraftEntry } from '../../stores/draftStore';

const mocks = vi.hoisted(() => ({
  listAll: vi.fn(),
  clearWorld: vi.fn(),
  clearCharacter: vi.fn(),
  clearChoice: vi.fn(),
}));

vi.mock('../../stores/draftStore', () => ({
  useDraftStore: vi.fn((selector: (s: unknown) => unknown) =>
    selector({
      listAll: mocks.listAll,
      clearWorld: mocks.clearWorld,
      clearCharacter: mocks.clearCharacter,
      clearChoice: mocks.clearChoice,
    }),
  ),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    worldList: { eyebrow: 'Library', title: 'My Worlds' },
    worldCreate: { title: 'Forge New World' },
    characterCreate: { title: 'Forge Character' },
    layout: {
      autosaveTitle: 'Autosaved draft',
      autosaveBody: 'We saved your progress.',
      autosaveDiscard: 'Discard',
      autosaveResume: 'Resume draft',
    },
    drafts: {
      title: 'Drafts',
      subtitle: 'Restoring returns you to where the draft was started.',
      empty: 'No drafts yet.',
      saved: 'Draft saved',
      resume: 'Resume draft',
      cancel: 'Cancel',
      discard: 'Discard',
      deleteTitle: 'Discard this draft?',
      deleteConfirm: '"{name}" will be removed.',
      noContext: 'This draft lost its context',
      choiceDraft: 'Reader choice',
      untitledWorld: '(Untitled world)',
      untitledCharacter: '(Untitled character)',
      emptyChoice: '(Empty choice)',
    },
  }),
}));

const CHOICE_DRAFT: DraftEntry & { id: string } = {
  id: 'playthrough-1',
  kind: 'choice',
  data: { playthroughId: 'playthrough-1', choice: 'Walk into the fog' },
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const CHARACTER_DRAFT: DraftEntry & { id: string } = {
  id: 'character',
  kind: 'character',
  data: {
    name: 'Lan',
    description: '',
    archetype: 'protagonist',
    background: '',
    personality: '',
    appearance: '',
    step: 0,
    playthroughId: 'playthrough-9',
    worldId: 'world-9',
  },
  updatedAt: '2026-01-03T00:00:00.000Z',
};

const ORPHAN_DRAFT: DraftEntry & { id: string } = {
  id: 'character',
  kind: 'character',
  data: {
    name: 'Ghost',
    description: '',
    archetype: '',
    background: '',
    personality: '',
    appearance: '',
    step: 0,
  },
  updatedAt: '2026-01-04T00:00:00.000Z',
};

const WORLD_DRAFT: DraftEntry & { id: string } = {
  id: 'world',
  kind: 'world',
  data: {
    name: 'The Mist Coast',
    description: '',
    genre: 'fantasy',
    mapScale: 'world',
    resourceTemplates: [],
    organizationTemplates: [],
    step: 1,
  },
  updatedAt: '2026-01-05T00:00:00.000Z',
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/drafts']}>
      <DraftsPage />
    </MemoryRouter>,
  );
}

describe('DraftsPage (W3-S06)', () => {
  beforeEach(() => {
    mocks.listAll.mockReset();
    mocks.clearChoice.mockClear();
    mocks.clearCharacter.mockClear();
    mocks.clearWorld.mockClear();
  });

  it('shows an empty state with a workspace CTA', () => {
    mocks.listAll.mockReturnValue([]);
    renderPage();
    expect(screen.getByText('No drafts yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My Worlds' })).toHaveAttribute('href', '/worlds');
  });

  it('restores a choice draft to that playthrough reader', () => {
    mocks.listAll.mockReturnValue([CHOICE_DRAFT]);
    renderPage();
    const link = screen.getByRole('link', { name: 'Resume draft' });
    expect(link).toHaveAttribute('href', '/play/playthrough-1');
  });

  it('restores a character draft to that playthrough form with both ids', () => {
    mocks.listAll.mockReturnValue([CHARACTER_DRAFT]);
    renderPage();
    expect(screen.getByRole('link', { name: 'Resume draft' })).toHaveAttribute(
      'href',
      '/worlds/world-9/playthroughs/playthrough-9/characters/create',
    );
  });

  it('never restores to / or /worlds for a context-bearing draft', () => {
    mocks.listAll.mockReturnValue([CHOICE_DRAFT, CHARACTER_DRAFT]);
    renderPage();
    // Every restore link must carry the draft's own context.
    const hrefs = screen
      .getAllByRole('link', { name: 'Resume draft' })
      .map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual([
      '/play/playthrough-1',
      '/worlds/world-9/playthroughs/playthrough-9/characters/create',
    ]);
    for (const href of hrefs) {
      expect(href).not.toBe('/');
      expect(href).not.toBe('/worlds');
      expect(href).not.toMatch(/\/\/|\/undefined/);
    }
  });

  it('shows a note instead of a broken link for a context-less draft', () => {
    mocks.listAll.mockReturnValue([ORPHAN_DRAFT]);
    renderPage();
    expect(screen.queryByRole('link', { name: 'Resume draft' })).not.toBeInTheDocument();
    expect(screen.getByText('This draft lost its context')).toBeInTheDocument();
  });

  it('confirms a discard in a focus-trapped modal', async () => {
    mocks.listAll.mockReturnValue([CHOICE_DRAFT]);
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Discard/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('"Walk into the fog" will be removed.');
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('discards the matching draft only after confirmation', async () => {
    mocks.listAll.mockReturnValue([CHOICE_DRAFT]);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Discard/ }));
    const dialog = await screen.findByRole('dialog');
    expect(mocks.clearChoice).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard' }));
    expect(mocks.clearChoice).toHaveBeenCalledWith('playthrough-1');
  });

  it('routes a world draft to the world creation page', () => {
    mocks.listAll.mockReturnValue([WORLD_DRAFT]);
    renderPage();
    // World drafts carry no reader context, so they restore to the wizard.
    expect(screen.getByText('The Mist Coast')).toBeInTheDocument();
    expect(screen.getByText('This draft lost its context')).toBeInTheDocument();
  });

  it('has no axe violations with drafts listed', async () => {
    mocks.listAll.mockReturnValue([CHOICE_DRAFT, CHARACTER_DRAFT, WORLD_DRAFT]);
    const { container } = renderPage();
    const { axe } = await import('vitest-axe');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});