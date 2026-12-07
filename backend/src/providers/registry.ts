import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';
import type { SharedV3ProviderOptions } from '@ai-sdk/provider';
import { decrypt } from '../services/encryption';
import { IAgentConfig, IAISettings, IImageConfig, IReasoningSettings, ReasoningEffort } from '../types/user.types';

/** Per-call provider options (reasoning/thinking) in AI SDK shape. */
export type AgentProviderOptions = SharedV3ProviderOptions;

/** A resolved LLM call target: the model plus any per-call provider options
 *  (reasoning/thinking) derived from the user's agent settings. Spread into
 *  `streamText({ model, providerOptions })`. */
export interface AgentModelHandle {
  model: LanguageModel;
  providerOptions?: AgentProviderOptions;
}

/** Fallback Anthropic thinking budgets per effort level (OpenAI/Google accept
 *  the level directly; Anthropic's budget-based thinking needs tokens). */
const ANTHROPIC_BUDGET_BY_EFFORT: Record<Exclude<ReasoningEffort, 'none'>, number> = {
  minimal: 1024,
  low: 2048,
  medium: 8192,
  high: 16000,
  xhigh: 32000,
  max: 64000,
};

/**
 * Map user reasoning settings to AI SDK `providerOptions` for a provider.
 * Returns undefined when the user left reasoning at the provider default.
 *
 * - openai / custom (OpenAI-compatible): `reasoningEffort` (custom endpoints
 *   receive it under both the `openai` key and our compatible-provider name).
 * - anthropic: explicit `thinkingBudget` wins; otherwise the effort level is
 *   converted to a token budget, and modern levels also pass `effort`.
 * - google: explicit `thinkingBudget` wins; otherwise `thinkingLevel`
 *   (minimal/low/medium/high — `xhigh`/`max` clamp to `high` on models that
 *   only support up to `high` in this SDK version).
 */
export function buildReasoningProviderOptions(
  provider: IAgentConfig['provider'],
  reasoning: IReasoningSettings | undefined,
): AgentProviderOptions | undefined {
  if (!reasoning) return undefined;
  const { effort, thinkingBudget } = reasoning;

  switch (provider) {
    case 'openai': {
      if (!effort) return undefined;
      return { openai: { reasoningEffort: effort } };
    }
    case 'custom': {
      if (!effort) return undefined;
      return {
        openai: { reasoningEffort: effort },
        tera: { reasoningEffort: effort },
      } as AgentProviderOptions;
    }
    case 'anthropic': {
      if (thinkingBudget !== undefined) {
        if (thinkingBudget <= 0) return { anthropic: { thinking: { type: 'disabled' } } };
        return { anthropic: { thinking: { type: 'enabled', budgetTokens: thinkingBudget } } };
      }
      if (!effort) return undefined;
      if (effort === 'none') return { anthropic: { thinking: { type: 'disabled' } } };
      return {
        anthropic: {
          thinking: { type: 'enabled', budgetTokens: ANTHROPIC_BUDGET_BY_EFFORT[effort] },
          ...(effort === 'low' || effort === 'medium' || effort === 'high' || effort === 'xhigh' || effort === 'max'
            ? { effort }
            : {}),
        },
      };
    }
    case 'google': {
      if (thinkingBudget !== undefined) {
        return { google: { thinkingConfig: { thinkingBudget, includeThoughts: true } } };
      }
      if (!effort) return undefined;
      if (effort === 'none') {
        return { google: { thinkingConfig: { thinkingBudget: 0, includeThoughts: true } } };
      }
      const thinkingLevel =
        effort === 'minimal' || effort === 'low' || effort === 'medium' ? effort : 'high';
      return { google: { thinkingConfig: { thinkingLevel, includeThoughts: true } } };
    }
    default:
      return undefined;
  }
}

/** Resolve a single LLM agent config to a model instance (+ reasoning options). */
export function resolveAgentModelHandle(config: IAgentConfig): AgentModelHandle {
  const apiKey = config.apiKey ? decrypt(config.apiKey) : undefined;
  const providerOptions = buildReasoningProviderOptions(config.provider, config.reasoning);

  switch (config.provider) {
    case 'openai': {
      const openai = createOpenAI({ apiKey, baseURL: config.baseUrl });
      return { model: openai(config.model), providerOptions };
    }
    case 'custom': {
      const url = config.baseUrl;
      if (!url) {
        throw new Error('Custom provider requires a baseUrl');
      }
      const openai = createOpenAICompatible({ name: 'Tera', apiKey, baseURL: url });
      return { model: openai(config.model), providerOptions };
    }
    case 'anthropic': {
      const anthropic = createAnthropic({ apiKey, baseURL: config.baseUrl });
      return { model: anthropic(config.model), providerOptions };
    }
    case 'google': {
      const google = createGoogleGenerativeAI({ apiKey, baseURL: config.baseUrl });
      return { model: google(config.model), providerOptions };
    }
    default:
      throw new Error(`Unknown provider: ${config.provider as string}`);
  }
}

/** Bare model resolution (reasoning options dropped) — kept for callers that
 *  only need a LanguageModel value. */
export function resolveAgentModel(config: IAgentConfig) {
  return resolveAgentModelHandle(config).model;
}

export interface UserProviderRegistry {
  getContextModel(): AgentModelHandle;
  getWriterModel(): AgentModelHandle;
  getSupportModel(): AgentModelHandle;
  getImageConfig(): IImageConfig;
}

export function createUserProviderRegistry(aiSettings: IAISettings): UserProviderRegistry {
  return {
    getContextModel: () => resolveAgentModelHandle(aiSettings.contextAgent),
    getWriterModel: () => resolveAgentModelHandle(aiSettings.writerAgent),
    getSupportModel: () => resolveAgentModelHandle(aiSettings.supportAgent),
    getImageConfig: () => aiSettings.imageAgent,
  };
}
