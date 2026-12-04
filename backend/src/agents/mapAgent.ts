import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { Continent, type IContinentDocument } from '../models/Continent';
import { Region, type IRegionDocument } from '../models/Region';
import { Location, type ILocationDocument } from '../models/Location';
import { Playthrough } from '../models/Playthrough';
import { emit } from '../services/sseManager';
import { initializeLocationDynamicStats } from '../services/characterService';
import { validateEntityStats } from '../utils/entityStats';
import { renderPrompt } from './prompts/renderPrompt';

export interface MapAgentParams {
  worldId: string;
  worldDescription: string;
  genre: string;
  model: LanguageModel;
}

interface LLMRegionOutput {
  name: string;
  description: string;
  terrainType: string;
  dangerLevel: number;
}

interface LLMContinentOutput {
  name: string;
  description: string;
  terrainType: string;
  climate: string;
  dominantCulture: string;
  regions: LLMRegionOutput[];
}

interface WorldMapOutput {
  continents: LLMContinentOutput[];
}

export async function generateWorldMap(
  params: MapAgentParams
): Promise<{ continents: IContinentDocument[]; regions: IRegionDocument[] }> {
  const { worldId, worldDescription, genre, model } = params;

  const userPrompt = `World Description: ${worldDescription}\nGenre: ${genre}\n\nGenerate a world map with continents and regions that fit this world.`;

  const result = streamText({
    model,
    system: renderPrompt('map.prompt.md'),
    prompt: userPrompt,
    temperature: 0.7,
  });

  const text = await result.text;
  const mapData = extractJson<WorldMapOutput>(text);

  if (!mapData?.continents || !Array.isArray(mapData.continents)) {
    throw new Error('Invalid map data structure: missing continents array');
  }

  const createdContinents: IContinentDocument[] = [];
  const createdRegions: IRegionDocument[] = [];

  for (const contData of mapData.continents) {
    const continent = await Continent.create({
      worldId,
      name: contData.name,
      description: contData.description,
      terrainType: contData.terrainType,
      climate: contData.climate,
      dominantCulture: contData.dominantCulture,
    });

    createdContinents.push(continent);

    if (contData.regions && Array.isArray(contData.regions)) {
      const regionIds: string[] = [];

      for (const regData of contData.regions) {
        const region = await Region.create({
          continentId: continent._id,
          name: regData.name,
          description: regData.description,
          terrainType: regData.terrainType,
          dangerLevel: regData.dangerLevel,
        });

        createdRegions.push(region);
        regionIds.push(region._id.toString());
      }

      await Continent.findByIdAndUpdate(
        continent._id,
        { $push: { regions: { $each: regionIds } } },
        { returnDocument: 'after' }
      );
    }
  }

  return { continents: createdContinents, regions: createdRegions };
}

export interface AddLocationParams {
  regionId: string;
  playthroughId: string;
  name: string;
  description: string;
  type: 'town' | 'dungeon' | 'wilderness' | 'ruin' | 'sanctuary' | 'crossroad';
  connectedTo?: string;
  dynamicStats?: Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>;
}

export async function addLocation(
  params: AddLocationParams
): Promise<ILocationDocument> {
  const { regionId, playthroughId, name, description, type, connectedTo, dynamicStats } = params;

  const region = await Region.findById(regionId).lean();
  if (!region) {
    throw new Error(`Region not found: ${regionId}`);
  }

  // Ensure the location always carries stats. Callers that don't pass
  // dynamicStats (spawn location, travel fallback) would otherwise persist an
  // empty block. Derive worldId from the playthrough and load the world's
  // location templates (or their complete defaults).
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
  }

  const location = await Location.create({
    regionId,
    playthroughId,
    name,
    description,
    type,
    discoveredAt: Date.now(),
    status: 'known',
    connectedLocations,
    dynamicStats: stats,
  });

  if (connectedTo) {
    await Location.findByIdAndUpdate(
      connectedTo,
      { $addToSet: { connectedLocations: location._id } },
      { returnDocument: 'after' }
    );
  }

  emit(playthroughId, 'location:discovered', {
    location: location.toObject(),
    regionId,
  });

  return location;
}