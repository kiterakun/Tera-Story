import { fromWireTheme, toWireTheme } from '../utils/themeBridge';
import { api } from './api';
import type { AgentConfig, ImageAgentConfig, UserSettings } from '@/types';

type SettingsResponse = { settings: Omit<UserSettings, 'theme'> & { theme?: unknown } };
export type GeneralSettings = Partial<Pick<UserSettings, 'theme' | 'language'>>;

function decode({ settings }: SettingsResponse): UserSettings {
  return { ...settings, theme: fromWireTheme(settings.theme) };
}

export async function getSettings(): Promise<UserSettings> {
  const response = await api.get<SettingsResponse>('/settings');
  return decode(response.data);
}

export async function updateSettings({ language, theme }: GeneralSettings): Promise<UserSettings> {
  const response = await api.put<SettingsResponse>('/settings', {
    ...(language !== undefined && { language }),
    ...(theme !== undefined && { theme: toWireTheme(theme) }),
  });
  return decode(response.data);
}

export async function updateAIConfig(data: unknown): Promise<UserSettings> {
  const response = await api.put<SettingsResponse>('/settings/ai', data);
  return decode(response.data);
}

export interface ModelCheckResult {
  ok: boolean;
  latencyMs?: number;
  contextWindow: number | null;
  source: 'config' | 'provider' | 'builtin' | 'none';
  error?: string;
}

/** Ping a model + resolve its context window (agentKey = saved config, or inline). */
export async function checkModel(data: {
  agentKey?: string;
  provider?: AgentConfig['provider'] | ImageAgentConfig['provider'];
  model?: string;
  baseUrl?: string;
  apiKey?: string;
}): Promise<ModelCheckResult> {
  const response = await api.post('/settings/check-model', data);
  return response.data as ModelCheckResult;
}
