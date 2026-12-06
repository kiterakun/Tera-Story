import { api } from './api';
import type { DynamicStat } from '@/types/entities';

export interface MapPosition { x: number; y: number; }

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