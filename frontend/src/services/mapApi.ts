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
  /** Estimated area. */
  area?: number;
  /** Unit of `area` (e.g. 'km²', 'mi²'). */
  areaUnit?: string;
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
  /** Estimated area. */
  area?: number;
  /** Unit of `area` (e.g. 'km²', 'mi²'). */
  areaUnit?: string;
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
  /** Estimated area. */
  area?: number;
  /** Unit of `area` (e.g. 'km²', 'ha'). */
  areaUnit?: string;
  discoveredAt: number;
  status: string;
  connectedLocations: string[];
  dynamicStats?: DynamicStat[];
  archivedAt?: string | null;
}

export interface MapData {
  continents: Continent[];
  regions?: Region[];
  /** Total world surface area (magnitude in `areaUnit`; world map only). */
  totalArea?: number | null;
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

// ── Continent / Region editing (map customiser) ────────────────────────

export interface ContinentUpdate {
  name?: string;
  description?: string;
  terrainType?: string;
  climate?: string;
  dominantCulture?: string;
  area?: number;
  areaUnit?: string;
  center?: MapPosition;
  neighborContinents?: string[];
}

export interface RegionUpdate {
  name?: string;
  description?: string;
  terrainType?: string;
  dangerLevel?: number;
  area?: number;
  areaUnit?: string;
  center?: MapPosition;
  neighborRegions?: string[];
  resources?: string[];
}

export async function updateContinent(continentId: string, payload: ContinentUpdate): Promise<Continent> {
  const res = await api.patch<{ status: string; data: { continent: Continent } }>(`/map/continent/${continentId}`, payload);
  return res.data.data.continent;
}

export async function deleteContinent(continentId: string): Promise<void> {
  await api.delete(`/map/continent/${continentId}`);
}

export async function createContinent(worldId: string, payload: ContinentUpdate & { name: string }): Promise<Continent> {
  const res = await api.post<{ status: string; data: { continent: Continent } }>(`/map/${worldId}/continents`, payload);
  return res.data.data.continent;
}

export async function updateRegion(regionId: string, payload: RegionUpdate): Promise<Region> {
  const res = await api.patch<{ status: string; data: { region: Region } }>(`/map/region/${regionId}`, payload);
  return res.data.data.region;
}

export async function deleteRegion(regionId: string): Promise<void> {
  await api.delete(`/map/region/${regionId}`);
}

export async function createRegion(continentId: string, payload: RegionUpdate & { name: string }): Promise<Region> {
  const res = await api.post<{ status: string; data: { region: Region } }>(`/map/continent/${continentId}/regions`, payload);
  return res.data.data.region;
}

// ── Multiverse map (MapNode tree) ──────────────────────────────────────

export type MapTierType = 'multiverse' | 'world' | 'planet' | 'region' | 'location';
export type WorldMapScale = 'multiverse' | 'world' | 'planet' | 'region';

export interface MapNode {
  _id: string;
  worldId: string;
  parentId?: string | null;
  playthroughId?: string | null;
  level: number;
  tierType: MapTierType;
  name: string;
  description: string;
  area?: number;
  areaUnit?: string;
  pos: MapPosition;
  neighbors?: string[];
  connectedNodeIds?: string[];
  status: string;
  mandatory?: Record<string, unknown>;
  dynamicStats?: DynamicStat[];
  archivedAt?: string | null;
}

export interface MapDraftNode {
  tierType: MapTierType;
  name: string;
  description: string;
  area?: number;
  areaUnit?: string;
  pos: MapPosition;
  neighborNames?: string[];
  dynamicStats?: Record<string, string | number>;
  children?: MapDraftNode[];
}

export interface MapDraft {
  nodes: MapDraftNode[];
}

export async function getMapTree(worldId: string): Promise<{ scale: WorldMapScale | null; nodes: MapNode[] }> {
  const res = await api.get<{ status: string; data: { scale: WorldMapScale | null; nodes: MapNode[] } }>(`/map/${worldId}/tree`);
  return res.data.data;
}

export async function createMapNode(
  worldId: string,
  payload: { parentId?: string | null; tierType: MapTierType; name: string; description?: string; area?: number; areaUnit?: string; pos?: MapPosition },
): Promise<{ nodeIds: string[] }> {
  const res = await api.post<{ status: string; data: { nodeIds: string[] } }>(`/map/${worldId}/nodes`, payload);
  return res.data.data;
}

export async function updateMapNode(nodeId: string, payload: Partial<MapNode>): Promise<MapNode> {
  const res = await api.patch<{ status: string; data: { node: MapNode } }>(`/map/node/${nodeId}`, payload);
  return res.data.data.node;
}

export async function deleteMapNode(nodeId: string): Promise<{ deleted: boolean; count: number }> {
  const res = await api.delete<{ status: string; data: { deleted: boolean; count: number } }>(`/map/node/${nodeId}`);
  return res.data.data;
}

/** Generate an AI draft (nested nodes) for the customiser — not persisted. */
export async function generateMapDraft(
  worldId: string,
  modelProvider: 'writer' | 'context' | 'support' = 'support',
  prompt?: string,
): Promise<MapDraft> {
  const res = await api.post<{ status: string; data: MapDraft }>(`/map/${worldId}/generate`, { modelProvider, prompt });
  return res.data.data;
}
