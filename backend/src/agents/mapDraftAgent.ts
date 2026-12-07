import type { LanguageModel } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
import { streamText } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { renderPrompt } from './prompts/renderPrompt';
import type { WorldMapScale } from '../models/World';
import type { MapTierType } from '../models/MapNode';
import { clampPoint } from '../services/story/mapGeometry';
import { MANDATORY_KEYS, UNBOUNDED_TIERS, normalizeStatKey } from './mapAgent';

/** A drafted node (before persistence) — nested via `children`. */
export interface MapDraftNode {
  tierType: MapTierType;
  name: string;
  description: string;
  area?: number;
  areaUnit?: string;
  pos: { x: number; y: number };
  neighborNames?: string[];
  mandatory?: Record<string, unknown>;
  dynamicStats?: Record<string, string | number>;
  children?: MapDraftNode[];
}

export interface MapDraft {
  nodes: MapDraftNode[];
}

export interface GenerateMapDraftParams {
  worldDescription: string;
  genre: string;
  scale: WorldMapScale;
  model: LanguageModel;
  /** Reasoning/thinking provider options from user agent settings. */
  providerOptions?: AgentProviderOptions;
  language: string;
  hint?: string;
}

/**
 * Ask the model for a DRAFT multiverse map skeleton (nested nodes) that the user
 * reviews and edits in the map customiser. Nothing is persisted here.
 *
 * The draft is the shared world skeleton: it stops above `location`, omits
 * area for the unbounded top tiers, keeps only the fixed mandatory keys per
 * tier, and normalises dynamic-stat keys to readable labels.
 */
export async function generateMapDraft(params: GenerateMapDraftParams): Promise<MapDraft> {
  const { worldDescription, genre, scale, model, providerOptions, language, hint } = params;

  const userPrompt = `World Description: ${worldDescription}\nGenre: ${genre}\nWorld scale: ${scale}.${hint ? `\nUser map hint (follow it closely — themes, names, layout): ${hint}` : ''}\n\nGenerate a DRAFT map skeleton (nested nodes) for the customiser. Start at the top tier for scale "${scale}" and nest downward, stopping at the tier above location.`;

  const result = streamText({
    model,
    providerOptions,
    system: renderPrompt('map-multiverse.prompt.md', { language, scale }),
    prompt: userPrompt,
    temperature: 0.7,
  });

  const text = await result.text;
  const parsed = extractJson<{ nodes?: MapDraftNode[] }>(text);

  const sanitizeStats = (stats: MapDraftNode['dynamicStats']): Record<string, string | number> => {
    if (!stats || typeof stats !== 'object') return {};
    const out: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(stats)) {
      const key = normalizeStatKey(k);
      if (key) out[key] = v;
    }
    return out;
  };

  const sanitizeMandatory = (
    tierType: MapTierType,
    mandatory: Record<string, unknown> | undefined,
  ): Record<string, unknown> => {
    const keys = MANDATORY_KEYS[tierType] ?? [];
    const out: Record<string, unknown> = {};
    if (!mandatory || typeof mandatory !== 'object') return out;
    for (const key of keys) {
      if (key in mandatory) out[key] = mandatory[key];
    }
    return out;
  };

  const sanitize = (nodes: MapDraftNode[] | undefined): MapDraftNode[] =>
    (nodes ?? [])
      // The world skeleton never contains locations — drop any the model emitted.
      .filter((n) => n.tierType !== 'location')
      .map((n) => ({
        tierType: n.tierType,
        name: String(n.name ?? ''),
        description: String(n.description ?? ''),
        ...(UNBOUNDED_TIERS.has(n.tierType)
          ? {}
          : {
              area: typeof n.area === 'number' && n.area > 0 ? n.area : undefined,
              areaUnit: n.areaUnit || undefined,
            }),
        pos: clampPoint(n.pos),
        neighborNames: Array.isArray(n.neighborNames) ? n.neighborNames : [],
        mandatory: sanitizeMandatory(n.tierType, n.mandatory as Record<string, unknown> | undefined),
        dynamicStats: sanitizeStats(n.dynamicStats),
        children: sanitize(n.children),
      }));

  return { nodes: sanitize(parsed?.nodes) };
}
