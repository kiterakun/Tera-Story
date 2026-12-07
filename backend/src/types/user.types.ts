/** Providers available to the three text (LLM) agents — image generation is separate. */
export type LLMProvider = 'openai' | 'anthropic' | 'google' | 'custom';

/** Providers available to the image agent only. `custom` is any
 *  OpenAI-compatible image endpoint (`POST {baseUrl}/images/generations`,
 *  requires a baseUrl; only standard OpenAI image parameters are sent). */
export type ImageProvider = 'openai' | 'google' | 'nvidia' | 'custom';

/** Cross-provider reasoning effort levels (mapped per provider at call time). */
export type ReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/** User-tunable reasoning/thinking controls for an LLM agent. */
export interface IReasoningSettings {
  /** Desired reasoning depth; undefined = provider/model default. */
  effort?: ReasoningEffort;
  /** Explicit thinking-token budget (Anthropic `budgetTokens` / Google
   *  `thinkingBudget`). Takes precedence over `effort` where both apply;
   *  0 disables thinking where the provider supports it. */
  thinkingBudget?: number;
}

export interface ILLMConfig {
  provider: LLMProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string; // stored encrypted in DB, masked in API responses
  /** Context window (max input tokens) for this model. Auto-detected via
   *  check-model when the provider exposes it; otherwise user-entered. */
  contextWindow?: number;
  reasoning?: IReasoningSettings;
}

export interface IImageConfig {
  provider: ImageProvider;
  model: string;
  baseUrl?: string;
  apiKey?: string; // stored encrypted in DB, masked in API responses
}

/** LLM agent config (context / writer / support). */
export type IAgentConfig = ILLMConfig;

export interface IAISettings {
  contextAgent: ILLMConfig;
  writerAgent: ILLMConfig;
  supportAgent: ILLMConfig;
  imageAgent: IImageConfig;
}

export interface IUserSettings {
  _id: string;
  userId: string;
  language: string; // e.g. 'en', 'vi'
  theme: string;
  aiSettings: IAISettings;
}

export interface IUser {
  _id: string;
  username: string;
  email: string;
  password: string; // hashed
  createdAt: Date;
  updatedAt: Date;
}
