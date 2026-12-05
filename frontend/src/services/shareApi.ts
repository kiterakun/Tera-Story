/** V1 playthrough sharing — the only public share contract used by the UI. */
import axios from 'axios';
import { api } from './api';

export interface ShareInfo {
  token: string;
  expiresAt: string;
}

export interface SharedChapter {
  index: number;
  title: string;
  content: string;
}

export interface SharedSnapshot {
  name: string;
  worldName: string;
  worldId: string;
  status: 'active' | 'paused' | 'completed';
  completedAt: string | null;
  chapters: SharedChapter[];
  owner: { username: string; displayName?: string };
  sharedAt: string;
  expiresAt: string;
}

interface ShareEnvelope<T> {
  status: 'success' | 'error';
  data?: T;
  error?: string | { message?: string };
}

/** The v1 router publishes JSON envelopes and runs before broad /api auth.
 *  Uses the shared axios client (not raw `fetch`) so the authenticated
 *  createShareToken call transparently refreshes an expired access token. */
function messageFrom(body?: ShareEnvelope<unknown>): string | undefined {
  if (!body || typeof body.error === 'undefined') return undefined;
  return typeof body.error === 'string' ? body.error : body.error?.message;
}

async function request<T>(
  path: string,
  options?: { method?: 'GET' | 'POST'; signal?: AbortSignal; body?: unknown },
): Promise<T> {
  try {
    const { data: body } = await api.request<ShareEnvelope<T>>({
      url: path,
      method: options?.method ?? 'GET',
      signal: options?.signal,
      data: options?.body,
    });
    if (body?.status === 'success' && body.data) return body.data;
    throw new Error(messageFrom(body) || 'Failed to load shared story');
  } catch (err) {
    // A non-2xx (or a non-JSON gateway error) rejects in axios; map it to the
    // same actionable messages the raw-fetch version produced.
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      const message = messageFrom(err.response?.data as ShareEnvelope<unknown> | undefined);
      throw new Error(
        message || (status === 404 ? 'Share link not found or expired' : 'Failed to load shared story'),
      );
    }
    throw err;
  }
}

export function createShareToken(playthroughId: string, signal?: AbortSignal): Promise<ShareInfo> {
  return request<ShareInfo>(`/v1/playthroughs/${encodeURIComponent(playthroughId)}/share`, {
    method: 'POST',
    signal,
  });
}

export function fetchSharedSnapshot(token: string, signal?: AbortSignal): Promise<SharedSnapshot> {
  return request<SharedSnapshot>(`/v1/share/token/${encodeURIComponent(token)}`, { signal });
}

// --- World sharing (non-v1 /api routes → plain JSON, not enveloped) ---

export interface WorldShareInfo {
  visibility: 'private' | 'public';
  token: string | null;
}

export async function getWorldShare(worldId: string): Promise<WorldShareInfo> {
  const { data } = await api.get<WorldShareInfo>(`/worlds/${worldId}/share`);
  return data;
}

export async function createWorldShare(worldId: string): Promise<WorldShareInfo> {
  const { data } = await api.post<WorldShareInfo>(`/worlds/${worldId}/share`);
  return data;
}

export async function deleteWorldShare(worldId: string): Promise<WorldShareInfo> {
  const { data } = await api.delete<WorldShareInfo>(`/worlds/${worldId}/share`);
  return data;
}