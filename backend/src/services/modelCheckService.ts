import type { IAgentConfig, IImageConfig } from '../types/user.types';

export type AnyAgentConfig = IAgentConfig | IImageConfig;

/**
 * Resolve a model's context window (max input tokens).
 *
 * Order:
 *  1. Explicit `contextWindow` on the agent config (user-entered or cached).
 *  2. A curated built-in map keyed by `provider/model` (fast, offline).
 *  3. `null` when unknown — the caller must treat this as "must ask the user".
 *
 * The built-in map is intentionally conservative and only covers common models;
 * anything else returns null so the UI forces a manual value rather than
 * guessing (a wrong guess silently truncates the story context).
 */
const BUILTIN_CONTEXT_WINDOWS: Record<string, number> = {
  // OpenAI
  'openai/gpt-4o': 128_000,
  'openai/gpt-4o-mini': 128_000,
  'openai/gpt-4.1': 1_000_000,
  'openai/gpt-4.1-mini': 1_000_000,
  'openai/gpt-4-turbo': 128_000,
  'openai/o1': 200_000,
  'openai/o3': 200_000,
  'openai/o3-mini': 200_000,
  // Anthropic
  'anthropic/claude-3-5-sonnet': 200_000,
  'anthropic/claude-3-7-sonnet': 200_000,
  'anthropic/claude-sonnet-4': 200_000,
  'anthropic/claude-opus-4': 200_000,
  'anthropic/claude-3-5-haiku': 200_000,
  // Google
  'google/gemini-1.5-pro': 2_000_000,
  'google/gemini-1.5-flash': 1_000_000,
  'google/gemini-2.0-flash': 1_000_000,
  'google/gemini-2.5-pro': 1_000_000,
};

function lookupBuiltin(provider: string, model: string): number | null {
  const key = `${provider}/${model}`.toLowerCase();
  if (BUILTIN_CONTEXT_WINDOWS[key]) return BUILTIN_CONTEXT_WINDOWS[key]!;
  // Fallback: match by model substring (covers versioned names like gpt-4o-2024-08-06).
  for (const [k, v] of Object.entries(BUILTIN_CONTEXT_WINDOWS)) {
    const [p, m] = k.split('/');
    if (p === provider.toLowerCase() && model.toLowerCase().includes(m!)) return v;
  }
  return null;
}

/** Synchronous best-effort resolution (config → builtin → null). */
export function resolveContextWindow(config: AnyAgentConfig): number | null {
  const configured = 'contextWindow' in config ? config.contextWindow : undefined;
  if (configured && configured > 0) return configured;
  return lookupBuiltin(config.provider, config.model);
}

export interface ModelCheckResult {
  ok: boolean;
  latencyMs?: number;
  contextWindow: number | null;
  source: 'config' | 'provider' | 'builtin' | 'none';
  error?: string;
}

async function fetchJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
    }
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

/** Best-effort provider-side context-window lookup (Gemini / OpenRouter / OpenAI-compatible /models). */
async function fetchProviderContextWindow(config: AnyAgentConfig, apiKey?: string): Promise<number | null> {
  const model = config.model;
  try {
    if (config.provider === 'google') {
      const base = (config.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
      const url = `${base}/v1beta/models/${encodeURIComponent(model)}`;
      const json = (await fetchJson(url, apiKey ? { 'x-goog-api-key': apiKey } : {})) as {
        inputTokenLimit?: number;
      };
      return typeof json.inputTokenLimit === 'number' ? json.inputTokenLimit : null;
    }

    // OpenAI-compatible /models endpoints (custom, OpenRouter) often expose context_length.
    if (config.provider === 'custom' || config.provider === 'openai') {
      const base = (config.baseUrl || (config.provider === 'openai' ? 'https://api.openai.com' : '')).replace(/\/$/, '');
      if (!base) return null;
      const url = `${base}/models/${encodeURIComponent(model)}`;
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const json = (await fetchJson(url, headers)) as {
        context_length?: number;
        context_window?: number;
      };
      return json.context_length ?? json.context_window ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Ping a model (tiny request) and resolve its context window.
 * Never throws — returns `{ ok: false, error }` on failure.
 */
export async function checkModel(config: AnyAgentConfig, apiKey?: string): Promise<ModelCheckResult> {
  const started = Date.now();
  const configuredWindow = 'contextWindow' in config ? config.contextWindow : undefined;

  // Image-only providers (NVIDIA NIM) have no text context window to probe —
  // report success without a misleading chat ping.
  if (config.provider === 'nvidia') {
    return {
      ok: true,
      latencyMs: Date.now() - started,
      contextWindow: configuredWindow ?? null,
      source: configuredWindow ? 'config' : 'none',
    };
  }

  // 1. Explicit config value wins.
  const fromConfig = resolveContextWindow(config);
  if (configuredWindow && configuredWindow > 0) {
    // Still ping to confirm the model works.
    const ping = await pingModel(config, apiKey);
    return {
      ok: ping.ok,
      latencyMs: Date.now() - started,
      contextWindow: configuredWindow,
      source: 'config',
      ...(ping.ok ? {} : { error: ping.error }),
    };
  }

  // 2. Ping + provider lookup.
  const ping = await pingModel(config, apiKey);
  if (!ping.ok) {
    return { ok: false, latencyMs: Date.now() - started, contextWindow: fromConfig, source: fromConfig ? 'builtin' : 'none', error: ping.error };
  }

  const fromProvider = await fetchProviderContextWindow(config, apiKey);
  if (fromProvider) {
    return { ok: true, latencyMs: Date.now() - started, contextWindow: fromProvider, source: 'provider' };
  }

  // 3. Builtin fallback.
  if (fromConfig) {
    return { ok: true, latencyMs: Date.now() - started, contextWindow: fromConfig, source: 'builtin' };
  }

  // 4. Unknown → user must enter.
  return { ok: true, latencyMs: Date.now() - started, contextWindow: null, source: 'none' };
}

async function pingModel(config: AnyAgentConfig, apiKey?: string): Promise<{ ok: boolean; error?: string }> {
  try {
    if (config.provider === 'google') {
      const base = (config.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
      const url = `${base}/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers['x-goog-api-key'] = apiKey;
      await fetchJsonWithBody(url, headers, {
        contents: [{ parts: [{ text: 'ping' }] }],
        generationConfig: { maxOutputTokens: 1 },
      });
      return { ok: true };
    }

    // OpenAI-compatible chat completions ping (openai, anthropic-compatible, custom).
    const base =
      config.baseUrl ||
      (config.provider === 'openai' ? 'https://api.openai.com' : '');
    if (!base) return { ok: false, error: 'Missing baseUrl for provider' };
    const url = `${base.replace(/\/$/, '')}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    await fetchJsonWithBody(url, headers, {
      model: config.model,
      messages: [{ role: 'user', content: 'ping' }],
      max_tokens: 1,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function fetchJsonWithBody(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
    }
    return (await res.json().catch(() => ({}))) as unknown;
  } finally {
    clearTimeout(timer);
  }
}