import { describe, it, expect } from 'vitest';
import { buildReasoningProviderOptions, createUserProviderRegistry } from '../../providers/registry';

describe('buildReasoningProviderOptions', () => {
  it('returns undefined when reasoning is unset (provider default)', () => {
    expect(buildReasoningProviderOptions('openai', undefined)).toBeUndefined();
    expect(buildReasoningProviderOptions('anthropic', {})).toBeUndefined();
    expect(buildReasoningProviderOptions('google', {})).toBeUndefined();
  });

  it('openai: maps effort to reasoningEffort', () => {
    expect(buildReasoningProviderOptions('openai', { effort: 'high' })).toEqual({
      openai: { reasoningEffort: 'high' },
    });
    expect(buildReasoningProviderOptions('openai', { effort: 'none' })).toEqual({
      openai: { reasoningEffort: 'none' },
    });
  });

  it('custom: maps effort for OpenAI-compatible endpoints', () => {
    const opts = buildReasoningProviderOptions('custom', { effort: 'low' }) as Record<string, { reasoningEffort: string }>;
    expect(opts.openai.reasoningEffort).toBe('low');
    expect(opts.tera.reasoningEffort).toBe('low');
  });

  it('anthropic: explicit thinkingBudget wins; effort converts to a budget', () => {
    expect(buildReasoningProviderOptions('anthropic', { thinkingBudget: 12000 })).toEqual({
      anthropic: { thinking: { type: 'enabled', budgetTokens: 12000 } },
    });
    expect(buildReasoningProviderOptions('anthropic', { thinkingBudget: 0 })).toEqual({
      anthropic: { thinking: { type: 'disabled' } },
    });
    const byEffort = buildReasoningProviderOptions('anthropic', { effort: 'medium' }) as {
      anthropic: { thinking: { type: string; budgetTokens: number }; effort?: string };
    };
    expect(byEffort.anthropic.thinking).toEqual({ type: 'enabled', budgetTokens: 8192 });
    expect(byEffort.anthropic.effort).toBe('medium');
  });

  it('google: thinkingBudget wins; effort maps to thinkingLevel', () => {
    expect(buildReasoningProviderOptions('google', { thinkingBudget: 4096 })).toEqual({
      google: { thinkingConfig: { thinkingBudget: 4096, includeThoughts: true } },
    });
    expect(buildReasoningProviderOptions('google', { effort: 'low' })).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'low', includeThoughts: true } },
    });
    expect(buildReasoningProviderOptions('google', { effort: 'xhigh' })).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'high', includeThoughts: true } },
    });
    expect(buildReasoningProviderOptions('google', { effort: 'none' })).toEqual({
      google: { thinkingConfig: { thinkingBudget: 0, includeThoughts: true } },
    });
  });
});

describe('createUserProviderRegistry (split LLM/image configs)', () => {
  it('returns reasoning providerOptions on LLM handles and the image config untouched', () => {
    const registry = createUserProviderRegistry({
      contextAgent: { provider: 'openai', model: 'gpt-5', reasoning: { effort: 'low' } },
      writerAgent: { provider: 'anthropic', model: 'claude-sonnet-4-5', reasoning: { thinkingBudget: 8000 } },
      supportAgent: { provider: 'google', model: 'gemini-2.5-flash', reasoning: { effort: 'minimal' } },
      imageAgent: { provider: 'nvidia', model: 'black-forest-labs/flux-3-image-klein' },
    });

    expect(registry.getContextModel().providerOptions).toEqual({ openai: { reasoningEffort: 'low' } });
    expect(registry.getWriterModel().providerOptions).toEqual({
      anthropic: { thinking: { type: 'enabled', budgetTokens: 8000 } },
    });
    expect(registry.getSupportModel().providerOptions).toEqual({
      google: { thinkingConfig: { thinkingLevel: 'minimal', includeThoughts: true } },
    });
    expect(registry.getImageConfig()).toEqual({
      provider: 'nvidia',
      model: 'black-forest-labs/flux-3-image-klein',
    });
  });
});
