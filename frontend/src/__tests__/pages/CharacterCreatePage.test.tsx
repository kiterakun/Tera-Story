{/* Normalise the labels: `getByLabelText` with a plain string is exact by
   default, and the primitive appends a `*` for required fields. */}
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CharacterCreatePage from '../../pages/CharacterCreatePage';

const ROUTE = '/worlds/world-1/playthroughs/playthrough-1/characters/create';

const mocks = vi.hoisted(() => ({
  createCharacter: vi.fn().mockResolvedValue({}),
  fetchPlaythrough: vi.fn().mockResolvedValue(undefined),
  enrichCharacter: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('../../lib/toast', () => ({
  showSuccess: mocks.showSuccess,
  showError: mocks.showError,
}));

vi.mock('../../services/supportApi', () => ({
  default: {},
  enrichCharacter: mocks.enrichCharacter,
}));

vi.mock('../../stores/storyStore', () => {
  const state = {
    currentPlaythrough: { _id: 'playthrough-1', worldId: 'world-1' },
    world: null,
    characters: [],
    isLoading: false,
    fetchPlaythrough: mocks.fetchPlaythrough,
    fetchCharacters: vi.fn(),
    createCharacter: mocks.createCharacter,
    refreshAll: vi.fn(),
  };
  return { useStoryStore: vi.fn((selector: (s: typeof state) => unknown) => selector(state)) };
});

const draftMocks = vi.hoisted(() => ({
  setCharacter: vi.fn(),
}));

vi.mock('../../stores/draftStore', () => ({
  useDraftStore: vi.fn((selector: (s: unknown) => unknown) =>
    selector({
      character: null,
      setCharacter: draftMocks.setCharacter,
      clearCharacter: vi.fn(),
    }),
  ),
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    characterCreate: {
      backToPlaythrough: 'Back to Playthrough',
      eyebrow: 'Protagonist first',
      title: 'Forge Character',
      subtitle: 'Breathe life into a new entity.',
      basicInfo: 'Basic information',
      requiredChip: 'Required',
      personalityBackground: 'Personality & background',
      initialStats: 'Initial stats',
      fromTemplates: 'From resourceTemplates',
      noTemplates: 'No templates yet.',
      previewTitle: 'Preview',
      previewCharacterCard: 'Character card',
      previewStats: 'Starting stats',
      aiRoleChips: 'Role',
      aiToneChips: 'Tone',
      aiLivePreview: 'Live preview',
      inspireMe: 'Inspire me',
      roleChipLabels: { protagonist: 'Protagonist', mentor: 'Mentor', trickster: 'Trickster', rival: 'Rival', guardian: 'Guardian' },
      toneChipLabels: { stoic: 'Stoic', cheerful: 'Cheerful', brooding: 'Brooding', curious: 'Curious', flippant: 'Flippant' },
      inspirationPrompts: ['A reclusive cartographer who has mapped every road but never left home.'],
      missingContext: 'Open a playthrough before creating a character.',
      name: 'Name',
      nameRequired: 'Name is required',
      namePlaceholder: 'E.g. Elara Vance',
      role: 'Role',
      protagonist: 'Protagonist',
      protagonistDesc: 'The main character.',
      npc: 'NPC',
      npcDesc: 'A supporting character.',
      description: 'Description',
      descriptionPlaceholder: 'Describe your character',
      statsNote: 'Stats initialise from the world templates.',
      background: 'Background',
      backgroundPlaceholder: 'Origin story',
      personality: 'Personality',
      personalityPlaceholder: 'Core traits',
      goals: 'Goals',
      goalsPlaceholder: 'What they want',
      appearance: 'Appearance',
      appearancePlaceholder: 'Physical description',
      aiGenerateTitle: 'AI Character Generator',
      aiGenerateHint: 'Describe a concept and the AI details it.',
      aiPromptPlaceholder: 'E.g. A cynical assassin...',
      aiGenerateCharacter: 'Forge with AI',
      aiGenerating: 'Generating...',
      cancel: 'Cancel',
      saveDraft: 'Save draft',
      draftSaved: 'Draft saved',
      draftSaveFailed: 'Failed to save draft',
      forgeCharacter: 'Forge Character',
      forging: 'Forging...',
      failedToCreate: 'Failed to create character',
      aiEnrichFailed: 'AI enrichment failed.',
    },
    common: { retry: 'Retry' },
    toast: {
      characterCreated: 'Character created successfully',
      characterEnriched: 'Character details generated successfully',
      characterCreateFailed: 'Failed to create character',
      aiEnrichFailed: 'AI enrichment failed',
    },
    movement: {
      title: 'Travel capability',
      note: 'How far this character can travel in one move.',
      mode: 'Mode',
      range: 'Range',
      rangeHint: '0 = unlimited (teleport / godlike)',
      unit: 'Unit',
      costPerKm: 'Cost per km',
      costPerKmHint: 'Distance multiplier',
      conditions: 'Conditions',
      conditionsPlaceholder: 'e.g. only while the portal is open',
      unlimited: 'Unlimited',
      edit: 'Edit travel',
      save: 'Save travel',
      cancel: 'Cancel',
      saved: 'Travel capability updated',
      saveFailed: 'Could not update travel capability',
      defaultNote: 'Default',
      modes: {
        foot: 'On foot',
        mount: 'Mount / vehicle',
        flight: 'Flight',
        swim: 'Swim',
        teleport: 'Teleport',
        portal: 'Portal',
        custom: 'Custom',
      },
      units: {
        m: 'metres (m)',
        km: 'kilometres (km)',
        'thiên lý': 'thiên lý',
        'dặm': 'miles (dặm)',
        AU: 'AU',
        'năm ánh sáng': 'light-years',
        'vũ trụ': 'cosmic (unlimited)',
        custom: 'custom (as km)',
      },
    },
  }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[ROUTE]}>
      <Routes>
        <Route
          path="/worlds/:worldId/playthroughs/:playthroughId/characters/create"
          element={<CharacterCreatePage />}
        />
        <Route
          path="/worlds/:worldId/playthroughs/:playthroughId"
          element={<div>playthrough page</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

/** `Input` appends a required marker, so match the name loosely. */
function nameField() {
  return screen.getByRole('textbox', { name: /^Name\b/ });
}

describe('CharacterCreatePage (W3-S05)', () => {
  beforeEach(() => {
    mocks.createCharacter.mockClear();
    mocks.fetchPlaythrough.mockClear();
    mocks.enrichCharacter.mockReset();
  });

  it('renders the create form with the protagonist role preselected', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Forge Character' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Protagonist/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^NPC/ })).not.toBeChecked();
  });

  it('submits the unchanged payload with the real playthroughId from the URL', async () => {
    renderPage();
    fireEvent.change(nameField(), { target: { value: 'Elara Vance' } });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'A lantern keeper.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forge Character' }));

    expect(mocks.createCharacter).toHaveBeenCalledTimes(1);
    const [playthroughId, payload] = mocks.createCharacter.mock.calls[0]!;
    expect(playthroughId).toBe('playthrough-1');
    expect(payload).toMatchObject({
      name: 'Elara Vance',
      description: 'A lantern keeper.',
      role: 'protagonist',
    });
    // Optional fields are omitted, not sent as empty strings — the same
    // payload shape the previous implementation produced.
    expect(payload).not.toHaveProperty('background');
    expect(payload).not.toHaveProperty('goals');
  });

  it('blocks submit and surfaces an accessible field error when the name is empty', async () => {
    const { container } = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Forge Character' }));

    const alert = await within(container).findByTestId('character-form-error');
    expect(alert).toHaveTextContent('Name is required');
    expect(mocks.createCharacter).not.toHaveBeenCalled();

    // The error is announced by the control it belongs to.
    const input = within(container).getByRole('textbox', { name: /^Name\b/ });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)).toHaveTextContent('Name is required');
  });

  it('sends the background/personality/goals/appearance fields once filled', async () => {
    renderPage();
    fireEvent.change(nameField(), { target: { value: 'Lan' } });
    fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'Scribe daughter' } });
    fireEvent.change(screen.getByLabelText('Personality'), { target: { value: 'Stoic' } });
    fireEvent.change(screen.getByLabelText('Goals'), { target: { value: 'Keep the light' } });
    fireEvent.change(screen.getByLabelText('Appearance'), { target: { value: 'Grey coat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Forge Character' }));

    await vi.waitFor(() => expect(mocks.createCharacter).toHaveBeenCalled());
    expect(mocks.createCharacter.mock.calls[0]![1]).toMatchObject({
      name: 'Lan',
      background: 'Scribe daughter',
      personality: 'Stoic',
      goals: 'Keep the light',
      appearance: 'Grey coat',
    });
  });

  it('lets the user switch the role to npc', () => {
    renderPage();
    fireEvent.click(screen.getByRole('radio', { name: /^NPC/ }));
    fireEvent.change(nameField(), { target: { value: 'Bram' } });
    fireEvent.click(screen.getByRole('button', { name: 'Forge Character' }));
    expect(mocks.createCharacter.mock.calls[0]![1]).toMatchObject({ role: 'npc' });
  });

  it('navigates back to the playthrough route built from real URL params', () => {
    renderPage();
    const back = screen.getByRole('link', { name: 'Back to Playthrough' });
    expect(back).toHaveAttribute('href', '/worlds/world-1/playthroughs/playthrough-1');
    // No empty segments anywhere on the page.
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toMatch(/\/\/|\/undefined/);
    }
  });

  it('shows an AI generating state and fills the fields from the result', async () => {
    mocks.enrichCharacter.mockResolvedValue({
      characterName: 'Sable',
      characterDescription: 'A cartographer.',
      suggestedStats: [],
      background: 'Born inland',
      personality: 'Curious',
      goals: 'Map every road',
      appearance: 'Travel-worn boots',
    });
    renderPage();

    fireEvent.change(screen.getByRole('textbox', { name: 'AI Character Generator' }), {
      target: { value: 'a cartographer who never travelled' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forge with AI' }));

    await vi.waitFor(() => expect(mocks.enrichCharacter).toHaveBeenCalledWith(
      'a cartographer who never travelled',
      'world-1',
    ));
    await vi.waitFor(() => expect(nameField()).toHaveValue('Sable'));
    expect(mocks.showSuccess).toHaveBeenCalled();
  });

  it('shows an AI error state with a retry affordance', async () => {
    mocks.enrichCharacter.mockRejectedValue({ response: { data: { error: 'AI is down' } } });
    const { container } = renderPage();

    fireEvent.change(screen.getByRole('textbox', { name: 'AI Character Generator' }), {
      target: { value: 'anything' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forge with AI' }));

    const alert = await within(container).findByTestId('ai-character-error');
    expect(alert).toHaveTextContent('AI is down');
    expect(within(container).getByTestId('ai-retry-button')).toBeInTheDocument();
  });

  it('lists starting stats from world.resourceTemplates', () => {
    renderPage();
    // <aside> exposes the complementary role; label it so tests and
    // screen readers both address the preview panel.
    const preview = screen.getByRole('complementary', { name: 'Preview' });
    expect(within(preview).getByText('Starting stats')).toBeInTheDocument();
    expect(within(preview).getByText('No templates yet.')).toBeInTheDocument();
  });

  it('submits the chosen travel capability with the character', async () => {
    renderPage();
    fireEvent.change(nameField(), { target: { value: 'Elara Vance' } });
    fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'flight' } });
    fireEvent.change(screen.getByLabelText('Range'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'dặm' } });
    fireEvent.change(screen.getByLabelText('Conditions'), { target: { value: 'calm wind' } });
    fireEvent.click(screen.getByRole('button', { name: 'Forge Character' }));

    await vi.waitFor(() => expect(mocks.createCharacter).toHaveBeenCalled());
    expect(mocks.createCharacter.mock.calls[0]![1]).toMatchObject({
      movement: { mode: 'flight', range: 50, unit: 'dặm', conditions: 'calm wind' },
    });
  });

  it('saves the draft with the playthrough it belongs to', () => {
    renderPage();
    fireEvent.change(nameField(), { target: { value: 'Lan' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    // The saved payload carries the URL playthrough id so /drafts can
    // route restore straight back to this reader.
    expect(draftMocks.setCharacter).toHaveBeenCalledTimes(1);
    expect(draftMocks.setCharacter).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Lan',
        playthroughId: 'playthrough-1',
        worldId: 'world-1',
      }),
    );
  });

  it('has no axe violations in the default state', async () => {
    const { container } = renderPage();
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });

  it('has no axe violations while the field error is showing', async () => {
    const { container } = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Forge Character' }));
    await within(container).findByTestId('character-form-error');
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});