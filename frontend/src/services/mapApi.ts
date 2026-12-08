import { api } from './api';
import type { DynamicStat } from '@/types/entities';

export interface MapPosition { x: number; y: number; }

// ── Multiverse map (MapNode tree) ──────────────────────────────────────

export type MapTierType = 'multiverse' | 'world' | 'planet' | 'super-continent' | 'region' | 'location';
export type WorldMapScale = 'multiverse' | 'world' | 'planet' | 'super-continent';

/**
 * Tier types top → bottom for each world scale (index 0 = top tier).
 * Mirrors `MAP_SCALE_TIERS` in backend/src/models/World.ts — single source of truth.
 */
export const MAP_SCALE_TIERS: Record<WorldMapScale, MapTierType[]> = {
  multiverse: ['multiverse', 'world', 'planet', 'region', 'location'],
  world: ['world', 'planet', 'region', 'location'],
  planet: ['planet', 'region', 'location'],
  // Siêu lục địa: top tier is the super-continent (same level as planet).
  'super-continent': ['super-continent', 'region', 'location'],
};

export interface MapDynamicStat {
  k: string;
  v: string | number | boolean;
  t: string;
  maxV?: number;
}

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
  portalEdgeIds?: string[];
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
  mandatory?: Record<string, unknown>;
  dynamicStats?: Record<string, string | number>;
  children?: MapDraftNode[];
}

export interface MapDraft {
  nodes: MapDraftNode[];
}

/**
 * Load the map tree. Without `playthroughId` this returns world-level nodes
 * only (map customiser); pass a playthrough id to also include that
 * playthrough's own nodes (in-playthrough screens).
 */
export async function getMapTree(
  worldId: string,
  playthroughId?: string,
): Promise<{ scale: WorldMapScale; nodes: MapNode[]; locked?: boolean }> {
  const res = await api.get<{ status: string; data: { scale: WorldMapScale; nodes: MapNode[]; locked?: boolean } }>(
    `/map/${worldId}/tree`,
    playthroughId ? { params: { playthroughId } } : undefined,
  );
  return res.data.data;
}

export async function createMapNode(
  worldId: string,
  payload: {
    parentId?: string | null;
    tierType: MapTierType;
    name: string;
    description?: string;
    area?: number;
    areaUnit?: string;
    pos?: MapPosition;
    neighbors?: string[];
    connectedNodeIds?: string[];
    portalEdgeIds?: string[];
    mandatory?: Record<string, unknown>;
    dynamicStats?: MapDynamicStat[];
  },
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