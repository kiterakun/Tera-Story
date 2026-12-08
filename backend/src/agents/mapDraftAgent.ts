import type { LanguageModel } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
import { streamText } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { renderPrompt } from './prompts/renderPrompt';
import { MAP_SCALE_TIERS, type WorldMapScale } from '../models/World';
import type { MapTierType } from '../models/MapNode';
import { clampPoint } from '../services/story/mapGeometry';
import { areaUnitToKm2 } from '../services/story/movementGraph';
import {
  UNBOUNDED_TIERS,
  normalizeStatKey,
  validateMandatory,
  defaultAreaUnit,
  type UpsertNodeInput,
} from './mapAgent';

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
  /** Reasoning/thinking options from user agent settings. */
  providerOptions?: AgentProviderOptions;
  language: string;
  hint?: string;
}

export interface GenerateWorldMapSkeletonParams extends GenerateMapDraftParams {
  worldName?: string;
  signal?: AbortSignal;
}

const KNOWN_AREA_UNITS = new Set(['km²', 'ha', 'm²', 'nghìn km²', 'triệu km²', 'tỷ km²', 'AU', 'năm ánh sáng']);

/** Deterministic varied position for a sibling whose pos is missing/invalid
 *  (golden-angle spiral) — prevents the old all-at-centre stacking that
 *  collapsed travel costs to ~0. */
function spiralPos(index: number): { x: number; y: number } {
  const angle = index * 2.399963;
  const radius = 0.16 + 0.09 * Math.sqrt(index + 1);
  return clampPoint({
    x: 0.5 + radius * Math.cos(angle),
    y: 0.5 + radius * Math.sin(angle),
  });
}

function sanitizeStats(stats: MapDraftNode['dynamicStats']): Record<string, string | number> {
  if (!stats || typeof stats !== 'object') return {};
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(stats)) {
    if (typeof v !== 'string' && typeof v !== 'number') continue;
    const key = normalizeStatKey(k);
    if (key) out[key] = v;
    if (Object.keys(out).length >= 8) break;
  }
  return out;
}

/**
 * Validate + repair a raw drafted tree against the same rules the
 * persistence layer enforces: exact tier chain from the scale's top tier
 * down to (but excluding) `location`, mandatory metrics per tier, required
 * bounded-tier areas with known units, and child scale discipline
 * (strictly smaller than parent, at least parent/10000). Invalid subtrees
 * are pruned (and counted in the log) instead of failing the whole draft.
 */
function validateDraftTree(rawNodes: MapDraftNode[] | undefined, scale: WorldMapScale): MapDraftNode[] {
  const chain = MAP_SCALE_TIERS[scale].filter((t) => t !== 'location') as MapTierType[];
  let pruned = 0;

  const walk = (
    nodes: MapDraftNode[],
    expectedTier: MapTierType | undefined,
    parentKm2: number | null,
  ): MapDraftNode[] => {
    if (!expectedTier) return [];
    const kept: MapDraftNode[] = [];
    nodes.forEach((n, siblingIndex) => {
      if (!n || typeof n !== 'object' || n.tierType !== expectedTier || !String(n.name ?? '').trim()) {
        pruned++;
        return;
      }
      let mandatory: Record<string, unknown>;
      try {
        mandatory = validateMandatory(expectedTier, n.mandatory as Record<string, unknown> | undefined);
      } catch {
        pruned++;
        return;
      }
      const unbounded = UNBOUNDED_TIERS.has(expectedTier);
      let area: number | undefined;
      let areaUnit: string | undefined;
      let ownKm2: number | null = null;
      if (!unbounded) {
        if (typeof n.area !== 'number' || !(n.area > 0)) {
          pruned++;
          return;
        }
        area = n.area;
        areaUnit = n.areaUnit && KNOWN_AREA_UNITS.has(n.areaUnit) ? n.areaUnit : defaultAreaUnit(expectedTier);
        ownKm2 = areaUnitToKm2(area, areaUnit);
        if (parentKm2 !== null && (ownKm2 >= parentKm2 || ownKm2 < parentKm2 / 10000)) {
          pruned++;
          return;
        }
      }
      const pos =
        n.pos && Number.isFinite(n.pos.x) && Number.isFinite(n.pos.y) ? clampPoint(n.pos) : spiralPos(siblingIndex);
      const nextTier = chain[chain.indexOf(expectedTier) + 1] as MapTierType | undefined;
      kept.push({
        tierType: expectedTier,
        name: String(n.name).trim(),
        description: String(n.description ?? ''),
        ...(unbounded ? {} : { area, areaUnit }),
        pos,
        neighborNames: Array.isArray(n.neighborNames) ? n.neighborNames.map(String) : [],
        mandatory,
        dynamicStats: sanitizeStats(n.dynamicStats),
        children: walk(Array.isArray(n.children) ? n.children : [], nextTier, ownKm2),
      });
    });
    return kept;
  };

  const roots = walk(Array.isArray(rawNodes) ? rawNodes : [], chain[0], null);
  if (pruned > 0) {
    console.warn(`[MapDraft] pruned ${pruned} invalid drafted node(s) during validation`);
  }
  return roots;
}

/**
 * THE shared map-generation core: one LLM draft pass + strict validation,
 * used by both the customiser AI draft (reviewed before applying) and the
 * spawn-time world skeleton seed (persisted immediately). Throws when no
 * valid root survives validation so callers can fall back.
 */
export async function generateWorldMapSkeleton(params: GenerateWorldMapSkeletonParams): Promise<MapDraft> {
  const { worldDescription, genre, scale, model, providerOptions, language, hint, worldName, signal } = params;

  const userPrompt = `${worldName ? `World name: ${worldName}\n` : ''}World Description: ${worldDescription}\nGenre: ${genre}\nWorld scale: ${scale}.${hint ? `\nUser map hint (follow it closely — themes, names, layout): ${hint}` : ''}\n\nGenerate a DRAFT map skeleton (nested nodes). Start at the top tier for scale "${scale}" and nest downward, stopping at the tier above location.`;

  const result = streamText({
    model,
    providerOptions,
    abortSignal: signal,
    system: renderPrompt('map-multiverse.prompt.md', { language, scale }),
    prompt: userPrompt,
    temperature: 0.7,
  });

  const text = await result.text;
  const parsed = extractJson<{ nodes?: MapDraftNode[] }>(text);
  const nodes = validateDraftTree(parsed?.nodes, scale);
  if (nodes.length === 0) {
    throw new Error('Generated map skeleton was empty or invalid after validation');
  }
  return { nodes };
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
  return generateWorldMapSkeleton(params);
}

/** Convert a validated draft into persistable upsert inputs (shared by the
 *  spawn-time seed and any future server-side draft apply). */
export function draftToUpsertInputs(draft: MapDraft): UpsertNodeInput[] {
  const convert = (n: MapDraftNode): UpsertNodeInput => ({
    tierType: n.tierType,
    name: n.name,
    description: n.description,
    ...(n.area !== undefined ? { area: n.area } : {}),
    ...(n.areaUnit ? { areaUnit: n.areaUnit } : {}),
    pos: n.pos,
    mandatory: n.mandatory,
    dynamicStats: Object.entries(n.dynamicStats ?? {}).map(([k, v]) => ({
      k,
      v,
      t: typeof v === 'number' ? 'number' : 'text',
    })),
    ...(n.children && n.children.length > 0 ? { children: n.children.map(convert) } : {}),
  });
  return draft.nodes.map(convert);
}
