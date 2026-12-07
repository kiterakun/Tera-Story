import type { AppTheme } from './theme';

/** Providers available to the three text (LLM) agents. */
export type LLMProvider = 'openai' | 'anthropic' | 'google' | 'custom';

/** Providers available to the image agent only. `custom` is any
 *  OpenAI-compatible image endpoint (requires a base URL). */
export type ImageProvider = 'openai' | 'google' | 'nvidia' | 'custom';

/** Cross-provider reasoning effort levels (mapped per provider at call time). */
export type ReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/** User-tunable reasoning/thinking controls for an LLM agent. */
export interface ReasoningSettings {
  /** Desired reasoning depth; absent = provider/model default. */
  effort?: ReasoningEffort;
  /** Explicit thinking-token budget; takes precedence over `effort` where both apply. */
  thinkingBudget?: number;
}

export interface AgentConfig {
  provider: LLMProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string;
  /** Context window (max input tokens). Auto-detected or user-entered. */
  contextWindow?: number;
  reasoning?: ReasoningSettings;
}

export interface ImageAgentConfig {
  provider: ImageProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface AISettings {
  contextAgent: AgentConfig;
  writerAgent: AgentConfig;
  supportAgent: AgentConfig;
  imageAgent: ImageAgentConfig;
}

export interface UserSettings {
  language: string;
  theme: AppTheme;
  aiSettings?: AISettings;
}
