import { useEffect, useRef, useState } from 'react';
import { BACKEND_ORIGIN } from '../utils/url';
import { api } from '../services/api';
import { useAuthStore } from '../stores/authStore';

type SSEEventHandler = (data: unknown) => void;

interface UseSSEOptions {
  onImageCompleted?: SSEEventHandler;
  onChapterCompleted?: SSEEventHandler;
  onCombatResolved?: SSEEventHandler;
  onCombatInitiated?: SSEEventHandler;
  onEntityUpdated?: SSEEventHandler;
  onLocationTravel?: SSEEventHandler;
  onAchievementUnlock?: SSEEventHandler;
  onLevelUp?: SSEEventHandler;
}

/**
 * Server-Sent Events hook for real-time push notifications.
 * Connects to GET /api/events/:playthroughId via EventSource.
 * Auth: cookies sent automatically for same-origin; token query param as fallback.
 * Auto-reconnects with exponential backoff (1s, 2s, 4s, max 30s).
 */
export function useSSE(
  playthroughId: string | undefined,
  token: string | undefined,
  options: UseSSEOptions = {},
) {
  const [isConnected, setIsConnected] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectDelayRef = useRef(1000);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    if (!playthroughId) return;

    function connect() {
      // Build absolute URL pointing to the backend Render origin.
      // Relative URLs only work in local dev where Vite proxies /api.
      const path = `/api/events/${playthroughId}`;
      const url = token
        ? `${BACKEND_ORIGIN}${path}?token=${encodeURIComponent(token)}`
        : `${BACKEND_ORIGIN}${path}`;

      const es = new EventSource(url);
      eventSourceRef.current = es;

      es.onopen = () => {
        setIsConnected(true);
        reconnectDelayRef.current = 1000; // reset backoff on successful connection
      };

      const wire = (eventName: string, handler?: SSEEventHandler) => {
        es.addEventListener(eventName, (e) => {
          try {
            const data = JSON.parse((e as MessageEvent).data);
            handler?.(data);
          } catch { /* ignore */ }
        });
      };
      wire('chapter:completed', (d) => optionsRef.current.onChapterCompleted?.(d));
      wire('combat:resolved', (d) => optionsRef.current.onCombatResolved?.(d));
      wire('combat:initiated', (d) => optionsRef.current.onCombatInitiated?.(d));
      wire('image:completed', (d) => optionsRef.current.onImageCompleted?.(d));
      wire('entity:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('entity:archived', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('character:created', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('character:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('item:created', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('item:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('special_item:created', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('special_item:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('stats:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('relationship:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('organization:created', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('organization:updated', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('location:discovered', (d) => optionsRef.current.onEntityUpdated?.(d));
      wire('location:travel', (d) => optionsRef.current.onLocationTravel?.(d));
      wire('achievement_unlock', (d) => optionsRef.current.onAchievementUnlock?.(d));
      wire('level_up', (d) => optionsRef.current.onLevelUp?.(d));

      es.onerror = () => {
        setIsConnected(false);
        es.close();

        // The stream usually dies on an expired access token during long
        // idle reads (no API calls to trigger the axios refresh). Try one
        // refresh first: on success the auth store token changes, the
        // effect re-runs with the fresh token, and this manual timer stands down.
        let refreshed = false;
        void api
          .post('/auth/refresh')
          .then((res) => {
            const fresh = (res.data as { token?: string })?.token;
            if (fresh) {
              useAuthStore.setState({ token: fresh, isAuthenticated: true });
              refreshed = true;
            }
          })
          .catch(() => { /* fall through to plain reconnect below */ })
          .finally(() => {
            const delay = reconnectDelayRef.current;
            reconnectTimerRef.current = setTimeout(() => {
              reconnectDelayRef.current = Math.min(delay * 2, 30000);
              if (!refreshed) connect();
            }, delay);
          });
      };
    }

    connect();

    return () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setIsConnected(false);
    };
  }, [playthroughId, token]);

  return { isConnected };
}
