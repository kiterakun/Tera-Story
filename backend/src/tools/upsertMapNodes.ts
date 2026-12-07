import { tool } from 'ai';
import { z } from 'zod';
import { upsertMapNodes, type UpsertNodeInput } from '../agents/mapAgent';
import { MapNode } from '../models/MapNode';
import { User } from '../models/User';
import { checkAchievements } from '../services/achievementService';
import { validateToolOutput } from './schemas';

const tierTypeSchema = z.enum(['multiverse', 'world', 'planet', 'super-continent', 'region', 'location']);

/** Recursive node input for the LLM (children nest to the next tier down). */
type NodeInput = {
  /** Existing node id — provide to UPDATE that node instead of creating a new one. */
  id?: string;
  tierType: z.infer<typeof tierTypeSchema>;
  name: string;
  description?: string;
  area?: number;
  areaUnit?: string;
  pos?: { x: number; y: number };
  parentId?: string | null;
  neighborIds?: string[];
  connectedNodeIds?: string[];
  portalEdgeIds?: string[];
  status?: 'undiscovered' | 'known' | 'visited' | 'cleared' | 'traveling';
  /** Locked mandatory metrics for this tier (fixed keys; provide meaningful values). */
  mandatory?: Record<string, unknown>;
  dynamicStats?: Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>;
  children?: NodeInput[];
};

function buildNodeInputSchema(languageLabel: string): z.ZodType<NodeInput> {
  const nodeInputSchema: z.ZodType<NodeInput> = z.object({
  id: z.string().optional().describe('Existing node id (from the LOCATION GRAPH) — provide to UPDATE that node (only changed fields) instead of creating a new one'),
  tierType: tierTypeSchema.describe('Tier of this node'),
  name: z.string().describe('Node name'),
  description: z.string().optional().describe('Short description'),
  area: z.number().positive().optional().describe('Estimated area (magnitude). Omit for multiverse/world — those tiers are unbounded and never carry an area'),
  areaUnit: z.string().optional().describe('Unit of area (km², nghìn km², triệu km², tỷ km², AU) — omit together with area for multiverse/world'),
  pos: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional().describe('Normalised position in the parent frame'),
  parentId: z.string().optional().nullable().describe('Parent node id (null for the top tier)'),
  neighborIds: z.array(z.string()).optional().describe('Symmetric same-tier neighbour ids'),
  connectedNodeIds: z.array(z.string()).optional().describe('Travel-graph neighbour ids (any tier)'),
  portalEdgeIds: z
    .array(z.string())
    .optional()
    .describe('Edges (subset of connectedNodeIds) that require a special event / teleport-portal mode — e.g. travel between worlds'),
  status: z.enum(['undiscovered', 'known', 'visited', 'cleared', 'traveling']).optional(),
  mandatory: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      `Locked mandatory metrics for this tier — fixed keys, provide MEANINGFUL values grounded in the chapter (do NOT leave blank/zero, do NOT invent new keys). Keys by tier: planet/super-continent → climate, environment, dangerLevel, population; region → terrainType, dangerLevel, resources (array of strings), controllingFaction; location → type, population, defense, leader. Values in ${languageLabel}.`,
    ),
  dynamicStats: z
    .array(z.object({ k: z.string(), v: z.union([z.string(), z.number(), z.boolean()]), t: z.string(), maxV: z.number().optional() }))
    .optional()
    .describe(
      `Custom stats only (never mandatory metrics). Provide 3-6 specific, meaningful stats grounded in the chapter. The key \`k\` MUST be a clear, human-readable label in ${languageLabel} with proper spacing/capitalisation (e.g. "Địa hình", "Hiện tượng", "Mức đe dọa", "Dân số") — NEVER snake_case or joined words like "địa_hình", "hien_tuong", "danger_level". Avoid empty, all-zero, or generic filler stats. For pool stats, maxV is this node's CURRENT cap (at or below the template hard ceiling) — not the ceiling itself.`,
    ),
  children: z.lazy(() => z.array(nodeInputSchema)).optional().describe('Child nodes (next tier down) — optional, do not force depth'),
  });
  return nodeInputSchema;
}

const upsertOutput = z.object({
  nodeIds: z.array(z.string()),
  errors: z.array(z.object({ name: z.string(), error: z.string() })).optional(),
});

/** Area units the movement graph understands; anything else is silently read as km². */
const KNOWN_AREA_UNITS = new Set(['km²', 'ha', 'm²', 'nghìn km²', 'triệu km²', 'tỷ km²', 'AU', 'năm ánh sáng']);
const AREA_REQUIRED_TIERS = new Set(['planet', 'super-continent', 'region', 'location']);

/**
 * Tool-side pre-validation for CREATE nodes: a missing pos defaults to the
 * parent centre (near-zero travel cost to everywhere) and a missing/invalid
 * area or unit silently corrupts travel costs, so reject here with a
 * fixable per-node error instead of persisting nonsense.
 */
function validateCreateNode(node: NodeInput): string | null {
  if (node.id) return null;
  if (!node.pos) {
    return `Node "${node.name}" needs a pos (normalised [0,1] position in its parent) — omit it only for the top tier. Vary positions so places are not stacked at the centre.`;
  }
  if (AREA_REQUIRED_TIERS.has(node.tierType)) {
    if (typeof node.area !== 'number' || !(node.area > 0)) {
      return `Node "${node.name}" (${node.tierType}) needs a positive area estimate.`;
    }
    if (!node.areaUnit || !KNOWN_AREA_UNITS.has(node.areaUnit)) {
      return `Node "${node.name}" has a missing/unknown areaUnit "${node.areaUnit ?? ''}" — use one of: ${[...KNOWN_AREA_UNITS].join(', ')}.`;
    }
  }
  for (const child of node.children ?? []) {
    const childError = validateCreateNode(child);
    if (childError) return childError;
  }
  return null;
}

export interface MapNodeToolParams {
  worldId: string;
  playthroughId?: string | null;
  chapterId?: string | null;
  /** Story language label interpolated into schema descriptions (e.g. "vi"). */
  language?: string;
  /** Owner for achievement hooks (map discoveries count as secrets found). */
  userId?: string;
}

/**
 * Create (or update) one node and, in a single call, any descendant nodes.
 * Does NOT force depth — the character may create a whole new branch or a
 * single node at any tier. Use this when the story introduces new geography
 * at any scale (a village-level place up to a new world/planet).
 */
export function makeUpsertMapNodesTool(params: MapNodeToolParams) {
  return tool({
    description:
      'Create or update map node(s) at ANY tier (multiverse/world/planet/region/location), optionally with descendants in one call. Do NOT force depth. Provide the tier mandatory metrics (meaningful values for every fixed key) AND custom dynamicStats (never duplicate mandatory). multiverse/world are unbounded — omit area/areaUnit for them. Use parentId to nest under an existing node.',
    inputSchema: z.object({
      nodes: z.array(buildNodeInputSchema(params.language ? `"${params.language}"` : 'the story language')).describe('One or more nodes to create/update'),
    }),
    execute: async ({ nodes }) => {
      const scopeFilter = params.playthroughId
        ? { playthroughId: params.playthroughId }
        : { worldId: params.worldId };
      const beforeCount = await MapNode.countDocuments(scopeFilter);

      const errors: Array<{ name: string; error: string }> = [];
      const validNodes: NodeInput[] = [];
      for (const node of nodes) {
        const problem = validateCreateNode(node);
        if (problem) errors.push({ name: node.name, error: problem });
        else validNodes.push(node);
      }

      let result: { nodeIds: string[]; errors: Array<{ name: string; error: string }> } = {
        nodeIds: [],
        errors: [],
      };
      try {
        result = await upsertMapNodes({
          worldId: params.worldId,
          playthroughId: params.playthroughId ?? null,
          chapterId: params.chapterId ?? null,
          nodes: validNodes as UpsertNodeInput[],
          collectErrors: true,
        });
      } catch (err) {
        errors.push({ name: '', error: err instanceof Error ? err.message : String(err) });
      }
      const allErrors = [...errors, ...result.errors];

      // New geography entering the story counts as a secret discovered.
      if (params.userId) {
        try {
          const afterCount = await MapNode.countDocuments(scopeFilter);
          if (afterCount > beforeCount) {
            await User.findByIdAndUpdate(params.userId, { $inc: { totalSecretsFound: 1 } });
            await checkAchievements(params.userId, {
              type: 'secret_discovered',
              data: {
                condition: 'secret_discovered',
                ...(params.playthroughId ? { playthroughId: params.playthroughId } : {}),
              },
            });
          }
        } catch (achErr) {
          console.error('Failed secret_discovered achievement hook:', achErr);
        }
      }

      return validateToolOutput(
        { nodeIds: result.nodeIds, ...(allErrors.length > 0 ? { errors: allErrors } : {}) },
        upsertOutput,
        'upsertMapNodes',
      );
    },
  });
}