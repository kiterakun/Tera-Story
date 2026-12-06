import { tool } from 'ai';
import { z } from 'zod';
import { MapNode } from '../models/MapNode';
import { Playthrough } from '../models/Playthrough';
import { upsertMapNodes, type UpsertNodeInput } from '../agents/mapAgent';
import { initializeNodeDynamicStats } from '../services/characterService';
import { validateToolOutput } from './schemas';
import { validateEntityStats } from '../utils/entityStats';

/**
 * Merge AI-provided flat values (dot-notation for nested objects) into stats.
 */
function mergeAiStats(
  stats: Array<{ k: string; v: string | number | boolean; t: string; maxV?: number; children?: unknown[] }>,
  aiStats: Record<string, string | number>,
): void {
  for (const stat of stats) {
    if (stat.t === 'object' && Array.isArray(stat.children)) {
      mergeAiStats(stat.children as typeof stats, aiStats);
      continue;
    }
    if (aiStats[stat.k] !== undefined) {
      const aiValue = aiStats[stat.k]!;
      if (stat.t === 'number' || stat.t === 'progress' || stat.t === 'pool') {
        const numVal = typeof aiValue === 'string' ? Number(aiValue) : aiValue;
        if (typeof numVal === 'number' && !isNaN(numVal)) {
          stat.v = numVal;
          if (stat.t === 'pool' && stat.maxV !== undefined && stat.v > stat.maxV) stat.v = stat.maxV;
        }
      } else {
        stat.v = String(aiValue);
      }
    }
  }
}

const discoverOutput = z.object({ nodeId: z.string(), name: z.string(), tierType: z.string() });

export interface DiscoverNodeToolParams {
  worldId: string;
  playthroughId: string;
  chapterId?: string;
  /** Default parent node when the model omits one. */
  parentId?: string | null;
  /** Default tier when the model omits one. */
  tierType?: 'multiverse' | 'world' | 'planet' | 'super-continent' | 'region' | 'location';
}

/**
 * Create a newly discovered node at ANY tier during the story (replaces the
 * location-only discoverLocation). Defaults to the current parent/tier.
 */
export function makeDiscoverNodeTool(params: DiscoverNodeToolParams) {
  return tool({
    description:
      'Create a new map node discovered during the story at any tier (location/region/planet/world/multiverse). Use when the narrative reveals a new place at any scale. Provide custom dynamicStats (dot-notation for nested). Optionally set parentId/tierType to place it elsewhere.',
    inputSchema: z.object({
      name: z.string().describe('Node name'),
      description: z.string().describe('Brief description and significance'),
      tierType: z
        .enum(['multiverse', 'world', 'planet', 'super-continent', 'region', 'location'])
        .optional()
        .describe('Tier of the node (defaults to the current tier)'),
      parentId: z.string().optional().nullable().describe('Parent node id (defaults to current)'),
      area: z.number().positive().optional(),
      areaUnit: z.string().optional(),
      connectedTo: z.string().optional().describe('Existing node id this one connects to'),
      dynamicStats: z
        .record(z.string(), z.union([z.string(), z.number()]))
        .optional()
        .describe('Custom stat values (dot-notation for object children). Defaults from world location templates if omitted.'),
    }),
    execute: async ({ name, description, tierType, parentId, area, areaUnit, connectedTo, dynamicStats: aiStats }) => {
      const tier = tierType ?? params.tierType ?? 'location';
      const parent = parentId ?? params.parentId ?? null;

      // Idempotency: reuse an existing node with the same name under the same parent.
      const existing = await MapNode.findOne({
        worldId: params.worldId,
        playthroughId: params.playthroughId,
        parentId: parent,
        name,
        archivedAt: null,
      }).lean();
      if (existing) {
        if (existing.status === 'undiscovered') {
          await MapNode.findByIdAndUpdate(existing._id, { $set: { status: 'known' } });
        }
        if (connectedTo && connectedTo !== existing._id.toString()) {
          await MapNode.findByIdAndUpdate(existing._id, { $addToSet: { connectedNodeIds: connectedTo } });
          await MapNode.findByIdAndUpdate(connectedTo, { $addToSet: { connectedNodeIds: existing._id } });
        }
        return validateToolOutput(
          { nodeId: existing._id.toString(), name: existing.name, tierType: existing.tierType },
          discoverOutput,
          'discoverNode',
        );
      }

      const defaultStats = await initializeNodeDynamicStats(params.worldId);
      if (aiStats && Object.keys(aiStats).length > 0) mergeAiStats(defaultStats, aiStats);
      validateEntityStats(defaultStats, 'mapNode', name);

      const input: UpsertNodeInput = {
        parentId: parent,
        tierType: tier,
        name,
        description,
        area,
        areaUnit,
        connectedNodeIds: connectedTo ? [connectedTo] : [],
        dynamicStats: defaultStats,
        status: 'known',
      };

      let nodeId: string;
      if (connectedTo) {
        const res = await upsertMapNodes({ worldId: params.worldId, playthroughId: params.playthroughId, chapterId: params.chapterId, nodes: [input] });
        nodeId = res.nodeIds[0]!;
        await MapNode.findByIdAndUpdate(connectedTo, { $addToSet: { connectedNodeIds: nodeId } });
      } else {
        const res = await upsertMapNodes({ worldId: params.worldId, playthroughId: params.playthroughId, chapterId: params.chapterId, nodes: [input] });
        nodeId = res.nodeIds[0]!;
      }

      void Playthrough;
      return validateToolOutput({ nodeId, name, tierType: tier }, discoverOutput, 'discoverNode');
    },
  });
}