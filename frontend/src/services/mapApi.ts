import { api } from './api';
import type { DynamicStat } from '@/types/entities';

export interface MapPosition { x: number; y: number; }

export interface Continent {
  _id: string;
  worldId: string;
  name: string;
  description: string;
  terrainType: string;
  climate: string;
  dominantCulture: string;
  position?: MapPosition;
  /** Normalised centre within the world frame [0,1]. */
  center?: MapPosition;
  /** Share of the world's area (Σ = 100 across continents). */
  areaPercent?: number;
  /** Optional normalised radius for drawing the footprint. */
  radius?: number;
  /** Symmetric adjacency: continents sharing a border. */
  neighborContinents?: string[];
  regions: Region[];
  imageUrl?: string;
}

export interface Region {
  _id: string;
  continentId: string;
  name: string;
  description: string;
  terrainType: string;
  position?: MapPosition;
  /** Normalised centre within the continent frame [0,1]. */
  center?: MapPosition;
  /** Share of the continent's area (Σ = 100 across regions). */
  areaPercent?: number;
  neighborRegions: string[];
  locations: Location[];
  dangerLevel: number;
  resources: string[];
}

export interface Location {
  _id: string;
  regionId: string;
  playthroughId: string;
  name: string;
  description: string;
  type: 'town' | 'dungeon' | 'wilderness' | 'ruin' | 'sanctuary' | 'crossroad';
  position?: MapPosition;
  /** Normalised position within the region frame [0,1]. */
  pos?: MapPosition;
  /** Share of the region's area (Σ = 100 across locations). */
  areaPercent?: number;
  discoveredAt: number;
  status: string;
  connectedLocations: string[];
  dynamicStats?: DynamicStat[];
  archivedAt?: string | null;
}

export interface MapData {
  continents: Continent[];
  regions?: Region[];
  /** Total world surface area (magnitude; world map only). */
  totalAreaKm2?: number | null;
  /** Display unit for the area (e.g. 'km²', 'năm ánh sáng'). */
  areaUnit?: string | null;
}

export interface LocationWithContext extends Location {
  region: Region | null;
}

export interface CurrentLocationContext {
  currentLocation: Location | null;
  region: Region | null;
  continent: Continent | null;
  connectedLocations: Location[];
}

export async function getWorldMap(worldId: string): Promise<MapData> {
  const res = await api.get<{ status: string; data: MapData }>(`/map/${worldId}`);
  return res.data.data;
}

export async function getContinent(_worldId: string, continentId: string): Promise<{ continent: Continent; regions: Region[] }> {
  const res = await api.get<{ status: string; data: { continent: Continent; regions: Region[] } }>(`/map/continent/${continentId}`);
  return res.data.data;
}

export async function getRegion(_worldId: string, regionId: string, playthroughId: string): Promise<{ region: Region; locations: Location[] }> {
  const res = await api.get<{ status: string; data: { region: Region; locations: Location[] } }>(`/map/region/${regionId}`, { params: { playthroughId } });
  return res.data.data;
}

export async function getTravelOptions(_worldId: string, locationId: string, playthroughId: string): Promise<{ currentLocation: Location; destinations: Location[] }> {
  const res = await api.get<{ status: string; data: { currentLocation: Location; destinations: Location[] } }>(`/map/travel-options/${locationId}`, { params: { playthroughId } });
  return res.data.data;
}

export async function getPlaythroughLocations(playthroughId: string): Promise<{ locations: LocationWithContext[] }> {
  const res = await api.get<{ status: string; data: { locations: LocationWithContext[] } }>(`/map/playthrough/${playthroughId}/locations`);
  return res.data.data;
}

export async function getCurrentLocationContext(playthroughId: string): Promise<CurrentLocationContext> {
  const res = await api.get<{ status: string; data: CurrentLocationContext }>(`/map/playthrough/${playthroughId}/current`);
  return res.data.data;
}

export async function generateWorldMap(
  worldId: string,
  modelProvider: 'writer' | 'context' | 'support' = 'writer',
  prompt?: string,
): Promise<MapData> {
  const res = await api.post<{ status: string; data: MapData }>(`/map/${worldId}/generate`, { modelProvider, prompt });
  return res.data.data;
}
