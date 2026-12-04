import type { AppTheme } from './theme';

export interface AgentConfig {
  provider: 'openai' | 'anthropic' | 'google' | 'custom' | 'nvidia';
  model: string;
  baseUrl?: string;
  apiKey?: string;
  /** Context window (max input tokens). Auto-detected or user-entered. */
  contextWindow?: number;
}

export interface AISettings {
  contextAgent: AgentConfig;
  writerAgent: AgentConfig;
  supportAgent: AgentConfig;
  imageAgent: AgentConfig;
}

export interface UserSettings {
  language: string;
  theme: AppTheme;
  aiSettings?: AISettings;
}
