import { api } from './api';
import type { AgentConfig, ImageAgentConfig, UserSettings } from '@/types';

export async function getSettings(): Promise<UserSettings> {
  const response = await api.get('/settings');
  return response.data.settings;
}

export async function updateSettings(data: unknown): Promise<UserSettings> {
  const response = await api.put('/settings', data);
  return response.data.settings;
}

export async function updateAIConfig(data: unknown): Promise<UserSettings> {
  const response = await api.put('/settings/ai', data);
  return response.data.settings;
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
