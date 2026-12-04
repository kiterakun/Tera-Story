import { useState, useEffect, useCallback } from 'react';
import * as fateThreadsApi from '../services/fateThreadsApi';
import type { FateThreadsGraph, PeekResponse } from '../services/fateThreadsApi';
import { useSettingsStore } from '../stores/settingsStore';
import { resolveGraphPhase, type GraphPhase } from '../components/fate/fateThreads.contract';

/**
 * useFateThreads — fate-thread graph + ghost-branch peek.
 *
 * W4-S02 must-do: a playthrough with no chapters yet is a legitimate
 * first-run state. The backend returns an empty graph (200) for it, which
 * used to render the same red "error" as a 500. `phase` now separates the
 * two so the page can show "chưa đủ dữ liệu" instead of a failure.
 */
export function useFateThreads(playthroughId: string | undefined) {
  const [graph, setGraph] = useState<FateThreadsGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [peekLoading, setPeekLoading] = useState(false);
  const [peekResult, setPeekResult] = useState<PeekResponse | null>(null);
  const [peekError, setPeekError] = useState<string | null>(null);

  const language = useSettingsStore((s) => s.settings?.language) || 'vi';

  const fetchThreads = useCallback(async () => {
    if (!playthroughId) {
      setLoading(false);
      setGraph(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fateThreadsApi.getThreads(playthroughId);
      setGraph(res.data);
    } catch {
      setError('Failed to load fate threads');
    } finally {
      setLoading(false);
    }
  }, [playthroughId]);

  const peekGhostThread = useCallback(
    async (chapterId: string, choiceIndex: number) => {
      if (!playthroughId) return;
      setPeekLoading(true);
      setPeekError(null);
      setPeekResult(null);
      try {
        const res = await fateThreadsApi.peekThread(
          playthroughId,
          chapterId,
          choiceIndex,
          language as 'en' | 'vi'
        );
        setPeekResult(res.data);
      } catch {
        // The backend also rejects "Cannot peek the chosen path" (403-style
        // 500). The reader already knows the walked path, so surface it as
        // an empty peek rather than a scary failure.
        setPeekError('');
      } finally {
        setPeekLoading(false);
      }
    },
    [playthroughId, language]
  );

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  const phase: GraphPhase = resolveGraphPhase(graph, {
    isLoading: loading,
    error,
    nodeCount: graph?.nodes.length ?? 0,
  });

  return {
    graph,
    loading,
    error,
    phase,
    refetch: fetchThreads,
    peekLoading,
    peekResult,
    peekError,
    peekGhostThread,
    clearPeek: () => {
      setPeekResult(null);
      setPeekError(null);
    },
  };
}