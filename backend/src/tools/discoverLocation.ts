import { tool } from 'ai';
import { z } from 'zod';
import { addLocation, revealLocation } from '../agents/mapAgent';
import { initializeLocationDynamicStats } from '../services/characterService';
import { Location } from '../models/Location';
import { validateToolOutput } from './schemas';
import { validateEntityStats } from '../utils/entityStats';
import type { IDynamicStat } from '../types/character.types';

/**
 * Recursively merge AI-provided values into dynamicStats, including object children.
 */
function mergeAiStats(stats: IDynamicStat[], aiStats: Record<string, string | number>): void {
  for (const stat of stats) {
    if (stat.t === 'object' && stat.children) {
      mergeAiStats(stat.children, aiStats);
      continue;
    }

    if (aiStats[stat.k] !== undefined) {
      const aiValue = aiStats[stat.k];

      if (stat.t === 'number' || stat.t === 'progress') {
        const numVal = typeof aiValue === 'string' ? Number(aiValue) : aiValue;
        if (typeof numVal === 'number' && !isNaN(numVal)) {
          stat.v = numVal;
        }
      } else if (stat.t === 'pool') {
        const numVal = typeof aiValue === 'string' ? Number(aiValue) : aiValue;
        if (typeof numVal === 'number' && !isNaN(numVal)) {
          stat.v = numVal;
          if (stat.maxV !== undefined && stat.v > stat.maxV) {
            stat.v = stat.maxV;
          }
        }
      } else if (stat.t === 'text' || stat.t === 'enum') {
        stat.v = String(aiValue);
      } else {
        stat.v = aiValue as string | number;
      }
    }
  }
}

const discoverLocationOutput = z.object({
  locationId: z.string(),
  name: z.string(),
  type: z.string(),
});

interface DiscoverLocationToolParams {
  playthroughId: string;
  /** Default region when the model does not specify one. */
  regionId?: string;
  worldId: string;
}

export function makeDiscoverLocationTool(params: DiscoverLocationToolParams) {
  const { playthroughId, worldId } = params;

  return tool({
    description:
      'Create a new location discovered during the story. Use when the narrative introduces a new place (town, dungeon, wilderness, ruin, sanctuary, or crossroad) that the characters visit. For object type stats, provide nested values as flat keys (e.g., "features.defense": 5). Optionally pass regionId to place the location in a different (adjacent) region.',
    inputSchema: z.object({
      name: z.string().describe('Location name'),
      description: z.string().describe('Brief description of the location and its significance'),
      type: z.enum(['town', 'dungeon', 'wilderness', 'ruin', 'sanctuary', 'crossroad']).describe('Type of location'),
      regionId: z.string().optional().describe('Optional region ID to place the location in (defaults to the current region)'),
      connectedTo: z.string().optional().describe('ID of an existing location this one connects to'),
      dynamicStats: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe(
        'An object mapping stat keys (from location resource templates) to values. E.g. { "danger_level": 5, "population": 200 }. For object type stats, use dot notation for nested children. If omitted, defaults from world location templates are used.'
      ),
    }),
    execute: async ({ name, description, type, regionId: inputRegionId, connectedTo, dynamicStats: aiStats }) => {
      const regionId = inputRegionId ?? params.regionId;
      if (!regionId) {
        throw new Error('discoverLocation requires a regionId (current region unavailable)');
      }

      // Idempotency: return existing location if one with the same name already exists.
      const existing = await Location.findOne({ playthroughId, regionId, name, archivedAt: null }).lean();
      if (existing) {
        // Reveal an undiscovered seed location when the story reaches it.
        if (existing.status === 'undiscovered') {
          await revealLocation(existing._id.toString());
        }
        // Merge a new connection on retry/resume without creating duplicates.
        if (connectedTo && connectedTo !== existing._id.toString()) {
          await Location.findByIdAndUpdate(existing._id, { $addToSet: { connectedLocations: connectedTo } });
          await Location.findByIdAndUpdate(connectedTo, { $addToSet: { connectedLocations: existing._id } });
        }
        return validateToolOutput({
          locationId: existing._id.toString(),
          name: existing.name,
          type: existing.type,
        }, discoverLocationOutput, 'discoverLocation');
      }

      // Get default stats from world location templates
      const defaultStats = await initializeLocationDynamicStats(worldId);

      // Merge AI-provided values with defaults (handles object type recursively)
      if (aiStats && Object.keys(aiStats).length > 0) {
        mergeAiStats(defaultStats, aiStats);
      }
      validateEntityStats(defaultStats, 'location', name);

      const location = await addLocation({
        regionId,
        playthroughId,
        name,
        description,
        type,
        connectedTo,
        dynamicStats: defaultStats,
      });

      return validateToolOutput({
        locationId: location._id.toString(),
        name: location.name,
        type: location.type,
      }, discoverLocationOutput, 'discoverLocation');
    },
  });
}