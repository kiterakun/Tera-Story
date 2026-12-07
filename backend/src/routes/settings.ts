import { Router, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { UserSettings } from '../models/UserSettings';
import { encrypt, decrypt } from '../services/encryption';
import { checkModel } from '../services/modelCheckService';
import { IAgentConfig, IAISettings, IImageConfig, ReasoningEffort } from '../types/user.types';

const router = Router();

const AGENT_KEYS = ['contextAgent', 'writerAgent', 'supportAgent', 'imageAgent'] as const;

// Mirror the UserSettings model enums so bad input is rejected with 400
// instead of being persisted (an invalid provider later breaks the registry).
// LLM agents and the image agent accept disjoint provider sets.
const VALID_LANGUAGES = ['en', 'vi'];
const VALID_THEMES = ['dark', 'light', 'cyberpunk', 'sepia', 'abyssal'];
const VALID_LLM_PROVIDERS = ['openai', 'anthropic', 'google', 'custom'];
const VALID_IMAGE_PROVIDERS = ['openai', 'google', 'nvidia', 'custom'];
const VALID_REASONING_EFFORTS: ReasoningEffort[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

function validProvidersForKey(key: (typeof AGENT_KEYS)[number]): string[] {
  return key === 'imageAgent' ? VALID_IMAGE_PROVIDERS : VALID_LLM_PROVIDERS;
}

const DEFAULT_AI_SETTINGS: IAISettings = {
  contextAgent: { provider: 'openai', model: 'gpt-4o' },
  writerAgent: { provider: 'openai', model: 'gpt-4o' },
  supportAgent: { provider: 'openai', model: 'gpt-4o' },
  imageAgent: { provider: 'openai', model: 'dall-e-3' },
};

function maskApiKey(key: string): string {
  if (key.length <= 4) return '****';
  return `sk-****${key.slice(-4)}`;
}

/**
 * A masked key is the placeholder the API returns to the client (never a real
 * secret). Clients echo it back unchanged when the user edits only the model /
 * baseUrl — it must be treated as "no change", never encrypted over the stored
 * key (that would wipe the real key and force re-entry).
 */
function isMaskedApiKey(value: string): boolean {
  return value === '****' || value.startsWith('sk-****');
}

function maskSettingsResponse(settings: object): Record<string, unknown> {
  const result: Record<string, unknown> = { ...(settings as Record<string, unknown>) };
  const ai = result.aiSettings as Record<string, Record<string, unknown>> | undefined;
  if (ai) {
    const maskedAI: Record<string, unknown> = {};
    for (const key of AGENT_KEYS) {
      const agent = ai[key];
      if (agent) {
        const maskedAgent = { ...agent };
        if (typeof maskedAgent.apiKey === 'string' && maskedAgent.apiKey) {
          try {
            const decrypted = decrypt(maskedAgent.apiKey);
            maskedAgent.apiKey = maskApiKey(decrypted);
          } catch {
            maskedAgent.apiKey = '****';
          }
        }
        maskedAI[key] = maskedAgent;
      }
    }
    result.aiSettings = maskedAI;
  }
  return result;
}

// GET /api/settings
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    let doc = await UserSettings.findOne({ userId });

    if (!doc) {
      doc = await UserSettings.create({
        userId,
        language: 'en',
        theme: 'dark',
        aiSettings: DEFAULT_AI_SETTINGS,
      });
    }

    const settings = doc.toObject();
    res.json({ settings: maskSettingsResponse(settings) });
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings
router.put('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { language, theme } = req.body;

    if (language !== undefined && !VALID_LANGUAGES.includes(language)) {
      res.status(400).json({ error: 'Invalid language' });
      return;
    }
    if (theme !== undefined && !VALID_THEMES.includes(theme)) {
      res.status(400).json({ error: 'Invalid theme' });
      return;
    }

    const update: Record<string, unknown> = {};
    if (language !== undefined) update.language = language;
    if (theme !== undefined) update.theme = theme;

    const doc = await UserSettings.findOneAndUpdate(
      { userId },
      {
        $set: update,
        $setOnInsert: { aiSettings: DEFAULT_AI_SETTINGS },
      },
      { returnDocument: 'after', upsert: true }
    );

    if (!doc) {
      res.status(500).json({ error: 'Failed to update settings' });
      return;
    }

    const settings = doc.toObject();
    res.json({ settings: maskSettingsResponse(settings) });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings/ai
router.put('/ai', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;

    // Get current settings to preserve existing encrypted keys
    const current = await UserSettings.findOne({ userId });
    const currentAI = current?.aiSettings;

    const updatedAI: Record<string, IAgentConfig | IImageConfig> = {};

    for (const key of AGENT_KEYS) {
      const isImage = key === 'imageAgent';
      const incoming = req.body[key] as (IAgentConfig & IImageConfig) | undefined;
      const existing = currentAI?.[key];

      if (incoming) {
        if (incoming.provider !== undefined && !validProvidersForKey(key).includes(incoming.provider)) {
          res.status(400).json({ error: `Invalid provider for ${key}` });
          return;
        }

        // Reasoning/thinking is LLM-only; validate before merging.
        let reasoning: IAgentConfig['reasoning'];
        if (!isImage && (incoming.reasoning !== undefined || (existing as IAgentConfig | undefined)?.reasoning)) {
          const inc = incoming.reasoning;
          const exc = isImage ? undefined : (existing as IAgentConfig | undefined)?.reasoning;
          const effort = inc?.effort ?? exc?.effort;
          const thinkingBudget = inc?.thinkingBudget ?? exc?.thinkingBudget;
          if (effort !== undefined && !VALID_REASONING_EFFORTS.includes(effort)) {
            res.status(400).json({ error: `Invalid reasoning effort for ${key}` });
            return;
          }
          if (
            thinkingBudget !== undefined &&
            (typeof thinkingBudget !== 'number' || !Number.isFinite(thinkingBudget) || thinkingBudget < 0)
          ) {
            res.status(400).json({ error: `Invalid thinking budget for ${key}` });
            return;
          }
          reasoning = {
            ...(effort !== undefined ? { effort } : {}),
            ...(thinkingBudget !== undefined ? { thinkingBudget } : {}),
          };
          if (Object.keys(reasoning).length === 0) reasoning = undefined;
        }

        const merged: IAgentConfig & IImageConfig = {
          provider: (incoming.provider ?? existing?.provider ?? 'openai') as never,
          model: incoming.model ?? existing?.model ?? (isImage ? 'dall-e-3' : 'gpt-4o'),
        };

        if (incoming.baseUrl !== undefined) {
          merged.baseUrl = incoming.baseUrl;
        } else if (existing?.baseUrl) {
          merged.baseUrl = existing.baseUrl;
        }

        if (incoming.apiKey && !isMaskedApiKey(incoming.apiKey)) {
          merged.apiKey = encrypt(incoming.apiKey);
        } else if (existing?.apiKey) {
          merged.apiKey = existing.apiKey;
        }

        if (!isImage) {
          const existingWindow = (existing as IAgentConfig | undefined)?.contextWindow;
          if (incoming.contextWindow !== undefined) {
            merged.contextWindow = incoming.contextWindow;
          } else if (existingWindow) {
            merged.contextWindow = existingWindow;
          }
          if (reasoning) merged.reasoning = reasoning;
        }

        updatedAI[key] = merged;
      } else if (existing) {
        updatedAI[key] = isImage
          ? {
              provider: (existing as IImageConfig).provider,
              model: existing.model,
              ...(existing.baseUrl && { baseUrl: existing.baseUrl }),
              ...(existing.apiKey && { apiKey: existing.apiKey }),
            }
          : {
              provider: (existing as IAgentConfig).provider,
              model: existing.model,
              ...(((existing as IAgentConfig).baseUrl && { baseUrl: (existing as IAgentConfig).baseUrl }) || {}),
              ...(existing.apiKey && { apiKey: existing.apiKey }),
              ...(((existing as IAgentConfig).contextWindow && {
                contextWindow: (existing as IAgentConfig).contextWindow,
              }) ||
                {}),
              ...(((existing as IAgentConfig).reasoning && { reasoning: (existing as IAgentConfig).reasoning }) || {}),
            };
      } else {
        updatedAI[key] = isImage
          ? { provider: 'openai', model: 'dall-e-3' }
          : { provider: 'openai', model: 'gpt-4o' };
      }
    }

    const doc = await UserSettings.findOneAndUpdate(
      { userId },
      { $set: { aiSettings: updatedAI } },
      { returnDocument: 'after', upsert: true }
    );

    if (!doc) {
      res.status(500).json({ error: 'Failed to update AI settings' });
      return;
    }

    const settings = doc.toObject();
    res.json({ settings: maskSettingsResponse(settings) });
  } catch (err) {
    console.error('Update AI settings error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/check-model — ping a model + resolve its context window.
// Accepts either a stored agentKey (uses the saved, decrypted key) or an inline
// config (provider/model/baseUrl/apiKey) so the user can test before saving.
router.post('/check-model', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { agentKey, provider, model, baseUrl, apiKey } = req.body as {
      agentKey?: string;
      provider?: IAgentConfig['provider'] | IImageConfig['provider'];
      model?: string;
      baseUrl?: string;
      apiKey?: string;
    };

    let config: IAgentConfig | IImageConfig;
    let resolvedKey: string | undefined;

    if (agentKey) {
      if (!AGENT_KEYS.includes(agentKey as (typeof AGENT_KEYS)[number])) {
        res.status(400).json({ error: 'Invalid agentKey' });
        return;
      }
      const doc = await UserSettings.findOne({ userId });
      const stored = doc?.aiSettings?.[agentKey as (typeof AGENT_KEYS)[number]];
      if (!stored) {
        res.status(404).json({ error: 'Agent config not found' });
        return;
      }
      config = stored;
      resolvedKey = stored.apiKey ? decrypt(stored.apiKey) : undefined;
    } else {
      if (!provider || !model) {
        res.status(400).json({ error: 'provider and model are required' });
        return;
      }
      if (!VALID_LLM_PROVIDERS.includes(provider) && !VALID_IMAGE_PROVIDERS.includes(provider)) {
        res.status(400).json({ error: 'Invalid provider' });
        return;
      }
      config = { provider, model, ...(baseUrl && { baseUrl }) } as IAgentConfig | IImageConfig;
      resolvedKey = apiKey || undefined;
    }

    const result = await checkModel(config, resolvedKey);
    res.json(result);
  } catch (err) {
    console.error('Check model error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
