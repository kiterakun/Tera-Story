import { api } from './api';
import { useAuthStore } from '../stores/authStore';

export interface GenerateChapterResponse {
  success: boolean;
  chapter: {
    _id: string;
    content: string;
    chapterIndex: number;
    choices: Array<{ text: string; type: 'continue' | 'new_arc' | 'custom'; travelTo?: string; travelMode?: 'foot' | 'mount' | 'flight' | 'swim' | 'teleport' | 'portal' | 'custom' }>;
    status: 'generating' | 'completed' | 'failed';
    toolsStatus?: 'pending' | 'running' | 'completed' | 'failed';
    playerChoice: string;
  };
  content: string;
}

/** A picked choice: plain text (legacy/custom) or the structured chapter choice. */
export type ChoiceSelection =
  | string
  | {
      text: string;
      type?: 'continue' | 'new_arc' | 'custom';
      travelTo?: string;
      travelMode?: 'foot' | 'mount' | 'flight' | 'swim' | 'teleport' | 'portal' | 'custom';
    };

export async function getStoryState(playthroughId: string) {
  const res = await api.get(`/story/${playthroughId}/state`);
  return res.data;
}

export async function generateChapter(playthroughId: string, choice: ChoiceSelection): Promise<GenerateChapterResponse> {
  const res = await api.post('/story/generate', { playthroughId, choice });
  return res.data;
}

/** Raw-fetch POST for SSE streams with one transparent token refresh on 401
 *  (mirrors the axios interceptor in api.ts). Cookie auth still flows via
 *  credentials; the Bearer header is refreshed for the retry. */
async function fetchStreamWithRefresh(url: string, body: unknown, signal: AbortSignal): Promise<Response> {
  const doFetch = () => {
    const bearerToken = useAuthStore.getState().token;
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
      signal,
    });
  };

  let response = await doFetch();
  if (response.status === 401) {
    try {
      const refreshed = await api.post<{ token: string }>('/auth/refresh');
      useAuthStore.setState({ token: refreshed.data.token, isAuthenticated: true });
      response = await doFetch();
    } catch {
      // Refresh failed — surface the original 401 response to the caller.
    }
  }
  return response;
}

/**
 * SSE streaming chapter generation.
 * Returns an object with a cancel function and emits callbacks:
 * - onToken: called for each text token
 * - onPhase: called when generation phase changes
 * - onComplete: called with final chapter data
 * - onError: called on error
 */
export function generateChapterStream(
  playthroughId: string,
  choice: ChoiceSelection,
  callbacks: {
    onToken: (token: string) => void;
    onPhase?: (phase: string, message: string) => void;
    onComplete: (data: GenerateChapterResponse) => void;
    onError: (error: string, details?: { phase?: string; details?: string }) => void;
  }
): { cancel: () => void } {
  const controller = new AbortController();
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

  // Include the Bearer token explicitly so the raw fetch behaves the
  // same as the axios instance (which sets Authorization via
  // interceptor). Cookie auth still flows via credentials: 'include'.
  //
  // NOTE: raw `fetch` is required here (not the shared axios client) because
  // this endpoint streams Server-Sent Events and we read `response.body`
  // incrementally. The browser axios adapter (XHR) buffers the whole body and
  // cannot stream, so SSE must use fetch (with one 401 refresh retry).
  fetchStreamWithRefresh(`${baseUrl}/story/generate-stream`, { playthroughId, choice }, controller.signal)
    .then(async (response) => {
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Stream failed' }));
        callbacks.onError(err.error || 'Stream failed', { phase: err.phase, details: err.details });
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        callbacks.onError('No stream available');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      // Guards against settling twice and against a clean EOF that arrives
      // without a `complete`/`error` event (e.g. a proxy closing the body
      // after the last token). Without this the promise would hang forever
      // and leave the reader stuck with isGenerating=true.
      let settled = false;
      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      // Process any complete/error event still sitting in the buffer after
      // the stream ends (final line may have no trailing newline).
      const flushBuffer = () => {
        const tail = buffer.trim();
        buffer = '';
        if (!tail) return;
        for (const line of tail.split('\n')) {
          if (line.startsWith('event: ')) {
            eventType = line.slice(7).trim();
          } else if (line.startsWith('data: ') && eventType) {
            try {
              const data = JSON.parse(line.slice(6));
              if (eventType === 'complete') {
                settle(() => callbacks.onComplete(data));
              } else if (eventType === 'error') {
                settle(() => callbacks.onError(data.error, { phase: data.phase, details: data.details }));
              }
            } catch { /* skip malformed data */ }
            eventType = '';
          }
        }
      };

      let eventType = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            eventType = line.slice(7).trim();
          } else if (line.startsWith('data: ') && eventType) {
            try {
              const data = JSON.parse(line.slice(6));
              if (eventType === 'token') {
                callbacks.onToken(data.token);
              } else if (eventType === 'phase') {
                callbacks.onPhase?.(data.phase, data.message);
              } else if (eventType === 'complete') {
                settle(() => callbacks.onComplete(data));
              } else if (eventType === 'error') {
                settle(() => callbacks.onError(data.error, { phase: data.phase, details: data.details }));
              }
            } catch { /* skip malformed data */ }
            eventType = '';
          }
        }
      }

      // Stream ended. Flush a trailing event, then fail loudly if neither
      // `complete` nor `error` was ever received.
      flushBuffer();
      settle(() => callbacks.onError('Connection closed before generation completed'));
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        callbacks.onError(err.message || 'Connection failed');
      }
    });

  return { cancel: () => controller.abort() };
}

export async function retryChapter(chapterId: string): Promise<GenerateChapterResponse> {
  const res = await api.post('/story/retry', { chapterId });
  return res.data;
}

export async function retryChapterTools(chapterId: string): Promise<GenerateChapterResponse> {
  const res = await api.post('/story/retry-tools', { chapterId });
  return res.data;
}

export interface GenerationState {
  _id: string;
  playthroughId: string;
  chapterId: string;
  status: 'running' | 'completed' | 'failed' | 'awaiting_user';
  currentPhase: 'context' | 'writing' | 'tools' | 'post_effects' | 'travel' | 'complete';
  phases: Array<{
    phase: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    attempts: number;
    maxAttempts: number;
    lastError?: { message: string; code?: string; timestamp: string };
  }>;
  autoRetryCount: number;
  userRetryCount: number;
  error?: {
    message: string;
    code?: string;
    failedPhase?: string;
    provider?: string;
    model?: string;
    details?: string;
  };
  /** Client-augmented from the generation-state response envelope. */
  stale?: boolean;
}

export interface GenerationStateResponse {
  state: GenerationState | null;
  recentEvents: EventLogEntry[];
  /** Backend-derived: running state abandoned >20min (e.g. server restart). */
  stale?: boolean;
  /** True when the client should offer Resume (awaiting_user or stale). */
  resumable?: boolean;
}

export async function getGenerationState(playthroughId: string): Promise<GenerationStateResponse> {
  const res = await api.get(`/story/${playthroughId}/generation-state`);
  return res.data;
}

/**
 * SSE streaming resume of a paused/failed generation.
 * Same callback shape as generateChapterStream.
 */
export function resumeChapterStream(
  playthroughId: string,
  callbacks: {
    onToken: (token: string) => void;
    onPhase?: (phase: string, message: string) => void;
    onComplete: (data: GenerateChapterResponse) => void;
    onError: (error: string, details?: { phase?: string; details?: string }) => void;
  }
): { cancel: () => void } {
  const controller = new AbortController();
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

  // NOTE: raw `fetch` (not axios) — SSE streaming needs `response.body`
  // incremental reads; the browser axios/XHR adapter cannot stream.
  fetchStreamWithRefresh(`${baseUrl}/story/resume`, { playthroughId }, controller.signal)
    .then(async (response) => {
      if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Resume failed' }));
        callbacks.onError(err.error || 'Resume failed', { phase: err.phase, details: err.details });
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        callbacks.onError('No stream available');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      // See generateChapterStream: guard double-settle and handle a clean EOF
      // that never delivered `complete`/`error`.
      let settled = false;
      const settle = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };

      let eventType = '';
      const flushBuffer = () => {
        const tail = buffer.trim();
        buffer = '';
        if (!tail) return;
        for (const line of tail.split('\n')) {
          if (line.startsWith('event: ')) {
            eventType = line.slice(7).trim();
          } else if (line.startsWith('data: ') && eventType) {
            try {
              const data = JSON.parse(line.slice(6));
              if (eventType === 'complete') {
                settle(() => callbacks.onComplete(data));
              } else if (eventType === 'error') {
                settle(() => callbacks.onError(data.error, { phase: data.phase, details: data.details }));
              }
            } catch { /* skip malformed data */ }
            eventType = '';
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            eventType = line.slice(7).trim();
          } else if (line.startsWith('data: ') && eventType) {
            try {
              const data = JSON.parse(line.slice(6));
              if (eventType === 'token') {
                callbacks.onToken(data.token);
              } else if (eventType === 'phase') {
                callbacks.onPhase?.(data.phase, data.message);
              } else if (eventType === 'complete') {
                settle(() => callbacks.onComplete(data));
              } else if (eventType === 'error') {
                settle(() => callbacks.onError(data.error, { phase: data.phase, details: data.details }));
              }
            } catch { /* skip malformed data */ }
            eventType = '';
          }
        }
      }

      flushBuffer();
      settle(() => callbacks.onError('Connection closed before generation completed'));
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        callbacks.onError(err.message || 'Connection failed');
      }
    });

  return { cancel: () => controller.abort() };
}

// ── Event Log ──────────────────────────────────────────────────────────────

export interface EventLogEntry {
  _id: string;
  playthroughId: string;
  chapterId?: string;
  type: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  source: string;
  title: string;
  description: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface EventLogListResponse {
  success: boolean;
  events: EventLogEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export async function listEvents(
  playthroughId: string,
  options: { page?: number; limit?: number; severity?: string; type?: string } = {}
): Promise<EventLogListResponse> {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  if (options.limit) params.set('limit', String(options.limit));
  if (options.severity) params.set('severity', options.severity);
  if (options.type) params.set('type', options.type);
  const res = await api.get(`/playthroughs/${playthroughId}/events?${params.toString()}`);
  return res.data;
}

export async function deleteEvent(eventId: string): Promise<void> {
  await api.delete(`/events/${eventId}`);
}

export async function deleteAllEvents(playthroughId: string): Promise<{ deletedCount: number }> {
  const res = await api.delete(`/playthroughs/${playthroughId}/events`);
  return res.data;
}

export interface SummarizeArcResponse {
  success: boolean;
  completedArc: {
    _id: string;
    title: string;
    arcIndex: number;
    summary: string;
  };
  newArc: {
    _id: string;
    title: string;
    arcIndex: number;
  };
}

export async function summarizeArc(playthroughId: string): Promise<SummarizeArcResponse> {
  const res = await api.post('/story/summarize-arc', { playthroughId });
  return res.data;
}

