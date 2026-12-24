import { create } from 'zustand';
import * as settingsApi from '../services/settingsApi';
import type { AISettings, UserSettings } from '@/types';

export type { AgentConfig, AISettings, ImageAgentConfig, ImageProvider, LLMProvider, ReasoningEffort, UserSettings } from '@/types';

interface SettingsState {
  settings: UserSettings | null;
  isLoading: boolean;
  fetchSettings: () => Promise<void>;
  updateSettings: (data: settingsApi.GeneralSettings) => Promise<void>;
  updateAIConfig: <K extends keyof AISettings>(agent: K, config: Partial<AISettings[K]>) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  settings: null,
  isLoading: false,
  fetchSettings: async () => {
    set({ isLoading: true });
    try {
      const data = await settingsApi.getSettings();
      set({ settings: data, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      console.error('Failed to fetch settings:', error);
    }
  },
  updateSettings: async (data) => {
    set({ isLoading: true });
    try {
      const updated = await settingsApi.updateSettings(data);
      set({ settings: updated, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      console.error('Failed to update settings:', error);
      throw error;
    }
  },
  updateAIConfig: async (agent, config) => {
    set({ isLoading: true });
    const currentSettings = get().settings;
    if (!currentSettings) {
      set({ isLoading: false });
      return;
    }

    // Merge the incoming config over the stored one, then drop the masked
    // apiKey placeholder (sk-****1234 / ****) so the backend keeps the real
    // stored key when the user only edits the model / baseUrl.
    const merged = {
      ...currentSettings.aiSettings?.[agent],
      ...config,
    };
    const apiKey = (merged as { apiKey?: unknown }).apiKey;
    if (typeof apiKey === 'string' && (apiKey === '****' || apiKey.startsWith('sk-****'))) {
      delete (merged as { apiKey?: unknown }).apiKey;
    }

    const payload = { [agent]: merged };

    try {
      // Expecting PUT /api/settings/ai with the specific agent payload to be handled correctly on backend
      const updated = await settingsApi.updateAIConfig(payload);
      set({ settings: updated, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      console.error('Failed to update AI config:', error);
      throw error;
    }
  }
}));
