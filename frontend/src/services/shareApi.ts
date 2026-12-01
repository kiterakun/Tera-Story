/** V1 playthrough sharing — the only public share contract used by the UI. */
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

/** The v1 router runs before broad /api auth and publishes JSON envelopes. */
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, options);
  let body: ShareEnvelope<T> | null = null;
  try {
    body = (await response.json()) as ShareEnvelope<T>;
  } catch {
    // A non-JSON gateway response is handled as an unavailable link below.
  }

  if (!response.ok || body?.status !== 'success' || !body.data) {
    const message = typeof body?.error === 'string' ? body.error : body?.error?.message;
    throw new Error(message || (response.status === 404 ? 'Share link not found or expired' : 'Failed to load shared story'));
  }
  return body.data;
}

export function createShareToken(playthroughId: string, signal?: AbortSignal): Promise<ShareInfo> {
  return request<ShareInfo>(`/v1/playthroughs/${encodeURIComponent(playthroughId)}/share`, {
    method: 'POST',
    credentials: 'include',
    signal,
  });
}

export function fetchSharedSnapshot(token: string, signal?: AbortSignal): Promise<SharedSnapshot> {
  return request<SharedSnapshot>(`/v1/share/token/${encodeURIComponent(token)}`, { signal });
}
