import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { Continent, type IContinentDocument } from '../models/Continent';
import { Region, type IRegionDocument } from '../models/Region';
import { Location, type ILocationDocument } from '../models/Location';
import { MapNode, type MapTierType, MAP_TIER_ORDER } from '../models/MapNode';
import { World } from '../models/World';
import { Playthrough } from '../models/Playthrough';
import { emit } from '../services/sseManager';
import { initializeLocationDynamicStats } from '../services/characterService';
import { validateEntityStats } from '../utils/entityStats';
import { renderPrompt } from './prompts/renderPrompt';
import {
  clampPoint,
  clampUnit,
  validateMapInvariants,
} from '../services/story/mapGeometry';

export interface MapAgentParams {
  worldId: string;
  worldDescription: string;
  genre: string;
  model: LanguageModel;
  /** Optional free-form user hint steering the map (counts, themes, layout…). */
  hint?: string;
}

interface LLMLocationOutput {
  name: string;
  description: string;
  type: 'town' | 'dungeon' | 'wilderness' | 'ruin' | 'sanctuary' | 'crossroad';
  area: number;
  areaUnit?: string;
  pos: { x: number; y: number };
}

interface LLMRegionOutput {
  name: string;
  description: string;
  terrainType: string;
  dangerLevel: number;
  area: number;
  areaUnit?: string;
  center: { x: number; y: number };
  neighborRegions: string[];
  seedLocations: LLMLocationOutput[];
}

interface LLMContinentOutput {
  name: string;
  description: string;
  terrainType: string;
  climate: string;
  dominantCulture: string;
  area: number;
  areaUnit?: string;
  center: { x: number; y: number };
  neighborContinents: string[];
  regions: LLMRegionOutput[];
}

interface WorldMapOutput {
  totalArea?: number;
  continents: LLMContinentOutput[];
}

export interface GeneratedMapResult {
  continents: IContinentDocument[];
  regions: IRegionDocument[];
  totalArea: number;
}

/** Default world area — Earth's surface (510.1M) is the average baseline. */
function defaultWorldArea(): number {
  return 510_100_000;
}

/**
 * A sensible, NON-ZERO default area (in km²) for a location, by type.
 * Locations are small, human-scale places — they should never inherit a
 * world-scale unit (e.g. "năm ánh sáng"/AU) or fall back to 0, which reads
 * as meaningless ("0 năm ánh sáng"). Values are ≥ 1 so they never round to 0
 * in the UI (formatArea rounds).
 */
export function defaultLocationArea(type: string): number {
  switch (type) {
    case 'town':
      return 5;
    case 'dungeon':
      return 2;
    case 'wilderness':
      return 50;
    case 'ruin':
      return 3;
    case 'sanctuary':
      return 1;
    case 'crossroad':
      return 1;
    default:
      return 1;
  }
}

/** The small unit used for locations by default (never a world-scale unit). */
const DEFAULT_LOCATION_UNIT = 'km²';

/** Evenly spread a normalised position that avoids exact duplicates. */
function jitterPoint(index: number, total: number): { x: number; y: number } {
  if (total <= 1) return { x: 0.5, y: 0.5 };
  const golden = 0.6180339887;
  return {
    x: clampUnit((index * golden) % 1),
    y: clampUnit((index * golden * 1.7) % 1),
  };
}

export async function generateWorldMap(params: MapAgentParams): Promise<GeneratedMapResult> {
  const { worldId, worldDescription, genre, model, hint } = params;

  // Resolve total world area + unit — auto-generate the area when the world has none.
  const world = await World.findById(worldId).lean();
  const areaUnit = world?.areaUnit || 'km²';
  let totalArea = world?.totalArea;
  if (!totalArea || totalArea <= 0) {
    totalArea = defaultWorldArea();
    await World.findByIdAndUpdate(
      worldId,
      { $set: { totalArea } },
      { returnDocument: 'after' },
    );
  }

  const userPrompt = `World Description: ${worldDescription}\nGenre: ${genre}\nTotal world area: ${totalArea} ${areaUnit}.${hint ? `\nUser map hint (follow it closely — counts, themes, layout): ${hint}` : ''}\n\nGenerate a world map with continents and regions that fit this world. Every area is an estimated magnitude (no percentages). Each continent, region and seed location also has its own "areaUnit" (the unit its area is expressed in). Continents and regions use "${areaUnit}" by default (pick a more fitting unit for a level if better, e.g. m², ha, km², AU). Seed LOCATIONS are small, human-scale places: give each a NON-ZERO area in a SMALL unit (m², ha, or km²) — do NOT use the world-scale unit (e.g. "${areaUnit}") for a location, and never leave a location area at 0. Make the numbers add up: all continents' area should sum to about ${totalArea}; within each continent, its regions' area should sum to about that continent's area; within each region, its seed locations' area should sum to about that region's area (convert units sensibly when they differ). Place centres on a normalised [0,1] grid and list symmetric neighbours. For each region, seed 2-4 undiscovered locations.`;

  const result = streamText({
    model,
    system: renderPrompt('map.prompt.md'),
    prompt: userPrompt,
    temperature: 0.7,
  });

  const resultText = await result.text;
  const mapData = extractJson<WorldMapOutput>(resultText);

  if (!mapData?.continents || !Array.isArray(mapData.continents)) {
    throw new Error('Invalid map data structure: missing continents array');
  }

  const createdContinents: IContinentDocument[] = [];
  const createdRegions: IRegionDocument[] = [];
  const continentByName = new Map<string, IContinentDocument>();
  const regionByName = new Map<string, IRegionDocument>();

  for (let ci = 0; ci < mapData.continents.length; ci += 1) {
    const contData = mapData.continents[ci]!;
    const continent = await Continent.create({
      worldId,
      name: contData.name,
      description: contData.description,
      terrainType: contData.terrainType,
      climate: contData.climate,
      dominantCulture: contData.dominantCulture,
      area: Number(contData.area) || 0,
      areaUnit: contData.areaUnit || areaUnit,
      center: clampPoint(contData.center),
    });
    createdContinents.push(continent);
    continentByName.set(continent.name, continent);

    const regions = Array.isArray(contData.regions) ? contData.regions : [];
    const regionIds: string[] = [];

    for (let ri = 0; ri < regions.length; ri += 1) {
      const regData = regions[ri]!;
      const region = await Region.create({
        continentId: continent._id,
        name: regData.name,
        description: regData.description,
        terrainType: regData.terrainType,
        dangerLevel: regData.dangerLevel,
        area: Number(regData.area) || 0,
        areaUnit: regData.areaUnit || areaUnit,
        center: clampPoint(regData.center),
      });
      createdRegions.push(region);
      regionByName.set(region.name, region);
      regionIds.push(region._id.toString());

      // Seed undiscovered locations (exist but the player does not know them yet).
      const seeds = Array.isArray(regData.seedLocations) ? regData.seedLocations : [];
      if (seeds.length > 0) {
        // Seed locations are world-level (playthroughId null) until a playthrough reveals them.
        // Pre-initialise stats from the world templates so they are complete from the start.
        const seedStats = await initializeLocationDynamicStats(worldId);
        for (let li = 0; li < seeds.length; li += 1) {
          const seed = seeds[li]!;
          const seedArea = Number(seed.area);
          await addLocation({
            regionId: region._id.toString(),
            playthroughId: undefined as unknown as string,
            name: seed.name,
            description: seed.description,
            type: seed.type,
            dynamicStats: seedStats,
            pos: clampPoint(seed.pos ?? jitterPoint(li, seeds.length)),
            // Locations are small places: default to km² (never the world-scale
            // unit) and a non-zero estimate so they never show "0 năm ánh sáng".
            area: seedArea > 0 ? seedArea : defaultLocationArea(seed.type),
            areaUnit: seed.areaUnit || DEFAULT_LOCATION_UNIT,
            status: 'undiscovered',
            autoConnect: true,
          });
        }
      }
    }

    await Continent.findByIdAndUpdate(
      continent._id,
      { $push: { regions: { $each: regionIds } } },
      { returnDocument: 'after' },
    );
  }

  // Wire symmetric continent neighbours (by name, fall back to nearest centre).
  for (let ci = 0; ci < mapData.continents.length; ci += 1) {
    const contData = mapData.continents[ci]!;
    const continent = createdContinents[ci]!;
    const neighborIds: string[] = [];
    for (const name of contData.neighborContinents ?? []) {
      const other = continentByName.get(name);
      if (other && other._id.toString() !== continent._id.toString()) {
        neighborIds.push(other._id.toString());
      }
    }
    for (const id of neighborIds) {
      await Continent.findByIdAndUpdate(id, { $addToSet: { neighborContinents: continent._id } });
    }
    if (neighborIds.length > 0) {
      await Continent.findByIdAndUpdate(continent._id, { $addToSet: { neighborContinents: { $each: neighborIds } } });
    }
  }

  // Wire symmetric region neighbours (by name within the same continent).
  for (let ci = 0; ci < mapData.continents.length; ci += 1) {
    const contData = mapData.continents[ci]!;
    const regions = Array.isArray(contData.regions) ? contData.regions : [];
    for (const regData of regions) {
      const region = regionByName.get(regData.name);
      if (!region) continue;
      const neighborIds: string[] = [];
      for (const name of regData.neighborRegions ?? []) {
        const other = regionByName.get(name);
        if (other && other._id.toString() !== region._id.toString()) {
          neighborIds.push(other._id.toString());
        }
      }
      for (const id of neighborIds) {
        await Region.findByIdAndUpdate(id, { $addToSet: { neighborRegions: region._id } });
      }
      if (neighborIds.length > 0) {
        await Region.findByIdAndUpdate(region._id, { $addToSet: { neighborRegions: { $each: neighborIds } } });
      }
    }
  }

  // Validate invariants (log-only): coordinates in range, symmetric edges.
  const issues = validateMapInvariants({
    points: createdContinents.map((c) => c.center as { x: number; y: number }),
    edges: [],
  });
  if (issues.length > 0) {
    console.warn('[MapGen] map invariants warning:', issues);
  }

  return { continents: createdContinents, regions: createdRegions, totalArea };
}

export interface AddLocationParams {
  regionId: string;
  playthroughId: string;
  name: string;
  description: string;
  type: 'town' | 'dungeon' | 'wilderness' | 'ruin' | 'sanctuary' | 'crossroad';
  connectedTo?: string;
  dynamicStats?: Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>;
  pos?: { x: number; y: number };
  area?: number;
  areaUnit?: string;
  status?: 'undiscovered' | 'known' | 'visited' | 'cleared';
  /** When true, connect the new location to the nearest existing location in the region. */
  autoConnect?: boolean;
}

export async function addLocation(params: AddLocationParams): Promise<ILocationDocument> {
  const {
    regionId,
    playthroughId,
    name,
    description,
    type,
    connectedTo,
    dynamicStats,
    pos,
    area,
    areaUnit,
    status,
    autoConnect,
  } = params;

  const region = await Region.findById(regionId).lean();
  if (!region) {
    throw new Error(`Region not found: ${regionId}`);
  }

  // Ensure the location always carries stats.
  let stats = dynamicStats;
  if (!stats || stats.length === 0) {
    const playthrough = await Playthrough.findById(playthroughId).select('worldId').lean();
    if (playthrough?.worldId) {
      stats = await initializeLocationDynamicStats(playthrough.worldId.toString());
    }
  }
  stats = validateEntityStats(stats ?? [], 'location', name);

  const connectedLocations: string[] = [];
  if (connectedTo) {
    connectedLocations.push(connectedTo);
  } else if (autoConnect) {
    // Connect to the nearest existing location in the same region (keeps the graph linked).
    const existing = await Location.find({ regionId, playthroughId }).select('_id pos').lean();
    let nearest: { id: string; d: number } | null = null;
    const p = clampPoint(pos);
    for (const loc of existing) {
      const lp = clampPoint(loc.pos as { x: number; y: number } | undefined);
      const d = Math.hypot(lp.x - p.x, lp.y - p.y);
      if (!nearest || d < nearest.d) nearest = { id: loc._id.toString(), d };
    }
    if (nearest) connectedLocations.push(nearest.id);
  }

  const location = await Location.create({
    regionId,
    playthroughId,
    name,
    description,
    type,
    discoveredAt: Date.now(),
    status: status ?? 'known',
    connectedLocations,
    pos: clampPoint(pos),
    // Never persist a meaningless 0 / world-scale unit for a location.
    area: typeof area === 'number' && area > 0 ? area : defaultLocationArea(type),
    areaUnit: areaUnit || DEFAULT_LOCATION_UNIT,
    dynamicStats: stats,
  });

  // Symmetric link.
  if (connectedTo) {
    await Location.findByIdAndUpdate(
      connectedTo,
      { $addToSet: { connectedLocations: location._id } },
      { returnDocument: 'after' },
    );
  }

  if (playthroughId) {
    emit(playthroughId, 'location:discovered', {
      location: location.toObject(),
      regionId,
    });
  }

  return location;
}

/**
 * Reveal an undiscovered location (exists on the map, player now knows it).
 * Used when the player travels to a seed location.
 */
export async function revealLocation(locationId: string): Promise<ILocationDocument | null> {
  const loc = await Location.findById(locationId).lean();
  if (!loc) return null;
  if (loc.status === 'undiscovered') {
    return Location.findByIdAndUpdate(
      locationId,
      { $set: { status: 'known' } },
      { returnDocument: 'after' },
    ).lean() as Promise<ILocationDocument | null>;
  }
  return loc as unknown as ILocationDocument;
}

// ── Multiverse map (MapNode) ────────────────────────────────────────────────

/** Locked mandatory metrics per tier (the agent must NOT recreate these). */
export function defaultMandatory(tierType: MapTierType): Record<string, unknown> {
  switch (tierType) {
    case 'multiverse':
      return {};
    case 'world':
      return {};
    case 'planet':
      return { climate: '', environment: '', dangerLevel: 1, population: 0 };
    case 'region':
      return { terrainType: '', dangerLevel: 1, resources: [], controllingFaction: '' };
    case 'location':
      return { type: '', population: 0, defense: 0, leader: '' };
    default:
      return {};
  }
}

/** Default area unit per tier (smallest unit is km² at location level). */
export function defaultAreaUnit(tierType: MapTierType): string {
  switch (tierType) {
    case 'location':
      return 'km²';
    case 'region':
      return 'nghìn km²';
    case 'planet':
      return 'triệu km²';
    case 'world':
      return 'tỷ km²';
    case 'multiverse':
      return 'năm ánh sáng';
    default:
      return 'km²';
  }
}

export interface UpsertNodeInput {
  id?: string;
  parentId?: string | null;
  tierType: MapTierType;
  name: string;
  description?: string;
  area?: number;
  areaUnit?: string;
  pos?: { x: number; y: number };
  neighborIds?: string[];
  connectedNodeIds?: string[];
  status?: 'undiscovered' | 'known' | 'visited' | 'cleared' | 'traveling';
  mandatory?: Record<string, unknown>;
  dynamicStats?: Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>;
  /** Recursively create child nodes (next tier down). Not required to go deep. */
  children?: UpsertNodeInput[];
}

function levelForTier(tierType: MapTierType): number {
  return MAP_TIER_ORDER.indexOf(tierType);
}

async function createNodeTree(
  worldId: string,
  playthroughId: string | null,
  chapterId: string | null,
  input: UpsertNodeInput,
  parentId: string | null,
  created: string[],
): Promise<string> {
  const level = levelForTier(input.tierType);
  const mandatory = { ...defaultMandatory(input.tierType), ...(input.mandatory ?? {}) };
  const node = await MapNode.create({
    worldId,
    parentId,
    playthroughId,
    level,
    tierType: input.tierType,
    name: input.name,
    description: input.description ?? '',
    area: typeof input.area === 'number' && input.area > 0 ? input.area : undefined,
    areaUnit: input.areaUnit || defaultAreaUnit(input.tierType),
    pos: clampPoint(input.pos),
    neighbors: [],
    connectedNodeIds: input.connectedNodeIds ?? [],
    status: input.status ?? 'known',
    mandatory,
    dynamicStats: input.dynamicStats ?? [],
    createdInChapterId: chapterId,
  });
  const nodeId = node._id.toString();
  created.push(nodeId);

  for (const child of input.children ?? []) {
    const childId = await createNodeTree(worldId, playthroughId, chapterId, child, node._id.toString(), created);
    await MapNode.findByIdAndUpdate(node._id, { $addToSet: { connectedNodeIds: childId } });
    await MapNode.findByIdAndUpdate(childId, { $addToSet: { connectedNodeIds: node._id } });
  }
  return nodeId;
}

/**
 * Create (or update) one node and, in a single call, any descendant nodes.
 * Does NOT force depth — callers may stop at any tier. Wires parent/child
 * travel edges and symmetric same-tier neighbours by id.
 */
export async function upsertMapNodes(params: {
  worldId: string;
  playthroughId?: string | null;
  chapterId?: string | null;
  nodes: UpsertNodeInput[];
}): Promise<{ nodeIds: string[] }> {
  const { worldId, playthroughId = null, chapterId = null, nodes } = params;
  const created: string[] = [];

  for (const input of nodes) {
    if (input.id) {
      const existing = await MapNode.findById(input.id).lean();
      if (existing) {
        await MapNode.findByIdAndUpdate(input.id, {
          $set: {
            ...(input.name ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(typeof input.area === 'number' ? { area: input.area } : {}),
            ...(input.areaUnit ? { areaUnit: input.areaUnit } : {}),
            ...(input.pos ? { pos: clampPoint(input.pos) } : {}),
            ...(input.status ? { status: input.status } : {}),
            ...(input.mandatory ? { mandatory: { ...defaultMandatory(input.tierType), ...input.mandatory } } : {}),
            ...(input.dynamicStats ? { dynamicStats: input.dynamicStats } : {}),
          },
        });
        created.push(input.id);
        continue;
      }
    }
    const id = await createNodeTree(worldId, playthroughId, chapterId, input, input.parentId ?? null, created);
    void id;
  }

  // Wire symmetric same-tier neighbours (by id).
  for (const input of nodes) {
    if (!input.id || !Array.isArray(input.neighborIds)) continue;
    for (const otherId of input.neighborIds) {
      if (otherId === input.id) continue;
      await MapNode.findByIdAndUpdate(input.id, { $addToSet: { neighbors: otherId } });
      await MapNode.findByIdAndUpdate(otherId, { $addToSet: { neighbors: input.id } });
    }
  }

  return { nodeIds: created };
}