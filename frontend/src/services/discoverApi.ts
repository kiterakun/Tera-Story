/**
 * Discover API — browse + fork public (shared) worlds and playthroughs.
 * Reads are public; fork requires auth (handled by the shared axios client).
 */
import { api } from './api';
import type { World } from '@/types';

export interface DiscoverWorldSummary {
  _id: string;
  name: string;
  description: string;
  genre: World['genre'];
  imageUrl?: string;
  createdAt: string;
}

export interface DiscoverPlaythrough {
  _id: string;
  name: string;
  status: 'active' | 'paused' | 'completed';
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  chapterCount: number;
}

export interface DiscoverWorldDetail {
  world: DiscoverWorldSummary & { resourceTemplates?: unknown[] };
  playthroughs: DiscoverPlaythrough[];
}

export interface DiscoverListResult {
  worlds: DiscoverWorldSummary[];
  total: number;
  page: number;
  totalPages: number;
}

export async function listPublicWorlds(params: {
  q?: string;
  genre?: string;
  page?: number;
}): Promise<DiscoverListResult> {
  const { data } = await api.get<DiscoverListResult>('/discover/worlds', { params });
  return data;
}

export async function getPublicWorld(id: string): Promise<DiscoverWorldDetail> {
  const { data } = await api.get<DiscoverWorldDetail>(`/discover/worlds/${id}`);
  return data;
}

export async function forkPublicWorld(id: string): Promise<{ worldId: string }> {
  const { data } = await api.post<{ worldId: string }>(`/discover/worlds/${id}/fork`);
  return data;
}

export async function forkPublicPlaythrough(
  id: string,
): Promise<{ worldId: string; playthroughId: string }> {
  const { data } = await api.post<{ worldId: string; playthroughId: string }>(
    `/discover/playthroughs/${id}/fork`,
  );
  return data;
}