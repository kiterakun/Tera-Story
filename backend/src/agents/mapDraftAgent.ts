import type { LanguageModel } from 'ai';
import { streamText } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { renderPrompt } from './prompts/renderPrompt';
import type { WorldMapScale } from '../models/World';
import type { MapTierType } from '../models/MapNode';
import { clampPoint } from '../services/story/mapGeometry';

/** A drafted node (before persistence) — nested via `children`. */
export interface MapDraftNode {
  tierType: MapTierType;
  name: string;
  description: string;
  area?: number;
  areaUnit?: string;
  pos: { x: number; y: number };
  neighborNames?: string[];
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
  language: string;
  hint?: string;
}

/**
 * Ask the model for a DRAFT multiverse map skeleton (nested nodes) that the user
 * reviews and edits in the map customiser. Nothing is persisted here.
 */
export async function generateMapDraft(params: GenerateMapDraftParams): Promise<MapDraft> {
  const { worldDescription, genre, scale, model, language, hint } = params;

  const userPrompt = `World Description: ${worldDescription}\nGenre: ${genre}\nWorld scale: ${scale}.${hint ? `\nUser map hint (follow it closely — themes, names, layout): ${hint}` : ''}\n\nGenerate a DRAFT map skeleton (nested nodes) for the customiser. Start at the top tier for scale "${scale}" and nest downward.`;

  const result = streamText({
    model,
    system: renderPrompt('map-multiverse.prompt.md', { language, scale }),
    prompt: userPrompt,
    temperature: 0.7,
  });

  const text = await result.text;
  const parsed = extractJson<{ nodes?: MapDraftNode[] }>(text);

  const sanitize = (nodes: MapDraftNode[] | undefined): MapDraftNode[] =>
    (nodes ?? []).map((n) => ({
      tierType: n.tierType,
      name: String(n.name ?? ''),
      description: String(n.description ?? ''),
      area: typeof n.area === 'number' && n.area > 0 ? n.area : undefined,
      areaUnit: n.areaUnit || undefined,
      pos: clampPoint(n.pos),
      neighborNames: Array.isArray(n.neighborNames) ? n.neighborNames : [],
      dynamicStats: n.dynamicStats && typeof n.dynamicStats === 'object' ? n.dynamicStats : {},
      children: sanitize(n.children),
    }));

  return { nodes: sanitize(parsed?.nodes) };
}