import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import SettingsPage from '../../pages/SettingsPage';

const mocks = vi.hoisted(() => ({
  updateSettings: vi.fn().mockResolvedValue(undefined),
  updateAIConfig: vi.fn().mockResolvedValue(undefined),
  setTheme: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

vi.mock('../../lib/toast', () => ({ showSuccess: mocks.showSuccess, showError: mocks.showError }));

const storeState = vi.hoisted(() => ({
  settings: {
    language: 'en',
    theme: 'astra',
    aiSettings: {
      contextAgent: { provider: 'openai', model: 'gpt-4o', baseUrl: '', apiKey: '' },
      writerAgent: { provider: 'openai', model: 'gpt-4o', baseUrl: '', apiKey: '' },
      supportAgent: { provider: 'openai', model: 'gpt-4o', baseUrl: '', apiKey: '' },
      imageAgent: { provider: 'openai', model: 'dall-e-3', baseUrl: '', apiKey: '' },
    },
  } as unknown,
  isLoading: false,
  fetchSettings: vi.fn().mockResolvedValue(undefined),
  updateSettings: mocks.updateSettings,
  updateAIConfig: mocks.updateAIConfig,
}));

vi.mock('../../stores/settingsStore', () => ({
  useSettingsStore: (selector?: (s: typeof storeState) => unknown) =>
    typeof selector === 'function' ? selector(storeState) : storeState,
}));

vi.mock('../../stores/uiStore', () => {
  const state = {
    theme: 'astra',
    setTheme: mocks.setTheme,
    readingFont: 'newsreader',
    setReadingFont: vi.fn(),
  };
  return {
    useUIStore: (selector?: (s: typeof state) => unknown) =>
      typeof selector === 'function' ? selector(state) : state,
  };
});

vi.mock('../../hooks/usePrivacySettings', () => ({
  usePrivacySettings: () => ({
    settings: {
      profileVisibility: 'friends',
      storyVisibility: 'friends',
      achievementVisibility: 'friends',
      allowFriendRequests: true,
      showOnLeaderboard: true,
    },
    isLoading: false,
    error: null,
    setSettings: vi.fn(),
    refetch: vi.fn(),
  }),
}));

vi.mock('../../components/social/PrivacySettings', () => ({
  PrivacySettings: () => <div data-testid="privacy-settings">privacy</div>,
}));

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    settings: {
      title: 'Settings',
      pageDesc: 'Appearance, language, AI and privacy.',
      general: 'General',
      privacy: 'Privacy',
      language: 'Language',
      languageHint: 'AI generates in your language.',
      theme: 'Theme',
      themeHint: 'Pick a theme.',
      themeLabels: { voyage: 'Hồng Diệp', ink: 'Thủy Mặc', sky: 'Thiên Hải', ember: 'Tàn Hỏa', astra: 'Tinh Đồ' },
      typography: 'Typography',
      typographyHint: 'Choose the reading face for story prose.',
      readingFont: 'Reading font',
      readingFontNewsreader: 'Newsreader (literary)',
      readingFontLora: 'Lora (classic)',
      readingFontGeorgia: 'Georgia (classic)',
      readingFontSystem: 'System (sans-serif)',
      readingFontReset: 'Reset to default',
      readingFontSample: 'Dấu tiếng Việt: á à ả ã ạ',
      saveGeneral: 'Save',
      saving: 'Saving...',
      loading: 'Loading settings...',
      aiConfig: 'AI Configuration',
      aiConfigDesc: 'Configure AI models per agent.',
      provider: 'Provider',
      modelName: 'Model Name',
      apiUrl: 'API Base URL',
      apiUrlHint: 'Override endpoint',
      customImageProviderHint: 'OpenAI-compatible endpoint required',
      apiKey: 'API Key',
      apiKeyHint: 'Leave masked to keep.',
      applyDetails: 'Apply',
      checkModel: 'Check Model',
      checkingModel: 'Checking...',
      modelCheckOk: 'Model reachable',
      modelCheckFail: 'Check failed',
      modelCheckUnknown: 'Context window unknown',
      autoDetected: 'auto-detected',
      contextWindow: 'Context Window (tokens)',
      contextWindowHint: 'Max input tokens.',
      reasoningEffort: 'Reasoning effort',
      reasoningEffortHint: 'Provider dependent.',
      reasoningDefault: 'Provider default',
      reasoningNone: 'No reasoning',
      reasoningMinimal: 'Minimal',
      reasoningLow: 'Low',
      reasoningMedium: 'Medium',
      reasoningHigh: 'High',
      reasoningXhigh: 'Extra high',
      reasoningMax: 'Maximum',
      thinkingBudget: 'Thinking budget (tokens)',
      thinkingBudgetHint: 'Explicit thinking budget.',
      saved: 'Saved!',
      privacyHint: 'Story visibility only hides identity.',
      contextAgent: 'Context Agent',
      contextAgentDesc: 'Consistency.',
      writerAgent: 'Writer Agent',
      writerAgentDesc: 'Prose.',
      supportAgent: 'Support Agent',
      supportAgentDesc: 'Ideas.',
      imageAgent: 'Image Agent',
      imageAgentDesc: 'Art.',
    },
    privacySettings: { loadFailed: 'Load failed' },
    gallery: { retry: 'Retry' },
    toast: {
      settingsSaved: 'Settings saved',
      settingsSaveFailed: 'Save failed',
      aiConfigSaved: 'AI saved',
      aiConfigSaveFailed: 'AI save failed',
    },
  }),
  persistLanguage: vi.fn(),
}));

describe('SettingsPage (W5-S02)', () => {
  beforeEach(() => {
    mocks.updateSettings.mockClear();
    mocks.setTheme.mockClear();
    mocks.showSuccess.mockClear();
    mocks.showError.mockClear();
  });

  it('renders the five theme choices with the local theme selected', () => {
    render(<SettingsPage />);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    const pressed = screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent);
    for (const name of ['Hồng Diệp', 'Thủy Mặc', 'Thiên Hải', 'Tàn Hỏa', 'Tinh Đồ']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', String(name === 'Tinh Đồ'));
    }
    expect(pressed.some((txt) => txt?.includes('Tinh Đồ'))).toBe(true);
  });

  it('applies a theme locally and passes local IDs to the settings store', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    await user.click(screen.getByRole('button', { name: /Tàn Hỏa/ }));
    expect(mocks.setTheme).toHaveBeenCalledWith('ember');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(mocks.updateSettings).toHaveBeenCalled());
    const payload = mocks.updateSettings.mock.calls[0]![0] as { theme: string };
    expect(payload.theme).toBe('astra');
  });

  it('renders all four AI agent cards', () => {
    render(<SettingsPage />);
    expect(screen.getByText('Context Agent')).toBeInTheDocument();
    expect(screen.getByText('Writer Agent')).toBeInTheDocument();
    expect(screen.getByText('Support Agent')).toBeInTheDocument();
    expect(screen.getByText('Image Agent')).toBeInTheDocument();
  });

  it('mounts the privacy section', () => {
    render(<SettingsPage />);
    expect(screen.getByTestId('privacy-settings')).toBeInTheDocument();
  });

  it('shows reasoning controls only on LLM agents and splits provider lists', () => {
    render(<SettingsPage />);
    // Reasoning effort selects exist for the three LLM agents, not the image agent.
    expect(document.getElementById('agent-writerAgent-reasoning')).not.toBeNull();
    expect(document.getElementById('agent-contextAgent-reasoning')).not.toBeNull();
    expect(document.getElementById('agent-supportAgent-reasoning')).not.toBeNull();
    expect(document.getElementById('agent-imageAgent-reasoning')).toBeNull();
    expect(document.getElementById('agent-imageAgent-thinkingbudget')).toBeNull();

    const writerProvider = document.getElementById('agent-writerAgent-provider') as HTMLSelectElement;
    const imageProvider = document.getElementById('agent-imageAgent-provider') as HTMLSelectElement;
    const writerOptions = Array.from(writerProvider.options).map((o) => o.value);
    const imageOptions = Array.from(imageProvider.options).map((o) => o.value);
    expect(writerOptions).toEqual(['openai', 'anthropic', 'google', 'custom']);
    expect(imageOptions).toEqual(['openai', 'google', 'nvidia', 'custom']);
  });

  it('shows the OpenAI-compatible hint when the image provider is custom', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    expect(screen.queryByText('OpenAI-compatible endpoint required')).not.toBeInTheDocument();

    const imageProvider = document.getElementById('agent-imageAgent-provider') as HTMLSelectElement;
    await user.selectOptions(imageProvider, 'custom');

    expect(screen.getByText('OpenAI-compatible endpoint required')).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = render(<SettingsPage />);
    expect((await axe(container)).violations).toEqual([]);
  });
});
