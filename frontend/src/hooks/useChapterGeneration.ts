import { useState, useCallback, useRef, useEffect } from 'react';
import * as storyApi from '../services/storyApi';
import type { ChoiceSelection, GenerateChapterResponse, GenerationState } from '../services/storyApi';
import { useTranslation } from '../i18n';

interface UseChapterGenerationReturn {
  isGenerating: boolean;
  isRetryingTools: boolean;
  isStreaming: boolean;
  streamingText: string;
  streamPhase: string;
  error: string | null;
  errorDetails: { phase?: string; details?: string } | null;
  generationState: GenerationState | null;
  isAwaitingUser: boolean;
  generateChapter: (playthroughId: string, choice: ChoiceSelection) => Promise<GenerateChapterResponse | null>;
  generateChapterStream: (playthroughId: string, choice: ChoiceSelection) => Promise<GenerateChapterResponse | null>;
  retryChapter: (chapterId: string) => Promise<GenerateChapterResponse | null>;
  retryTools: (chapterId: string) => Promise<GenerateChapterResponse | null>;
  resumeChapter: (playthroughId: string) => Promise<GenerateChapterResponse | null>;
  setGenerationState: (state: GenerationState | null) => void;
  clearError: () => void;
  cancelStream: () => void;
}

export function useChapterGeneration(): UseChapterGenerationReturn {
  const t = useTranslation();
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRetryingTools, setIsRetryingTools] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamPhase, setStreamPhase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<{ phase?: string; details?: string } | null>(null);
  const [generationState, setGenerationStateInternal] = useState<GenerationState | null>(null);
  // Sync wrapper: the polled generation state is authoritative for the phase
  // — mirror its currentPhase into streamPhase so the overlay/steps never lag
  // behind (or get stuck on) a stale SSE phase like "context" during writing.
  const setGenerationState = useCallback((state: GenerationState | null) => {
    setGenerationStateInternal(state);
    if (state?.currentPhase) {
      setStreamPhase(state.currentPhase);
    } else if (!state) {
      setStreamPhase('');
    }
  }, []);
  const cancelRef = useRef<(() => void) | null>(null);
  const isGeneratingRef = useRef(false);
  // Resolver of the in-flight stream promise. Aborting a stream (cancel or a
  // superseding generation) never reaches onComplete/onError, so without
  // settling here the awaiting caller would hang forever.
  const pendingResolveRef = useRef<((value: GenerateChapterResponse | null) => void) | null>(null);
  const settlePending = useCallback((value: GenerateChapterResponse | null) => {
    const resolve = pendingResolveRef.current;
    pendingResolveRef.current = null;
    resolve?.(value);
  }, []);

  // Unmount = DETACH, never abort. Aborting the fetch closed the SSE
  // connection, the server aborted the in-flight LLM stream, and navigation
  // or an F5 mid-generation killed the chapter — contradicting the
  // "refresh-safe" promise. The generation now continues server-side and
  // the poll/backendGenerating path on remount picks it up. Only the
  // explicit cancelStream() (user-initiated) aborts.
  useEffect(() => {
    return () => {
      settlePending(null);
      cancelRef.current = null;
    };
  }, [settlePending]);

  const isAwaitingUser =
    generationState?.status === 'awaiting_user' ||
    (generationState?.status === 'running' && generationState?.stale === true);

  /** Map internal English stream errors to localized copy. */
  const localizeStreamError = useCallback(
    (message: string): string => {
      if (message === 'Stream failed') return t.storyReader.streamFailed;
      if (message === 'No stream available') return t.storyReader.streamUnavailable;
      if (message === 'Connection closed before generation completed') return t.storyReader.connectionClosed;
      if (message === 'Connection failed') return t.storyReader.connectionFailed;
      if (message === 'Resume failed') return t.storyReader.resumeFailed;
      return message;
    },
    [t],
  );

  const generateChapter = useCallback(async (playthroughId: string, choice: ChoiceSelection): Promise<GenerateChapterResponse | null> => {
    if (isGeneratingRef.current) return null;
    isGeneratingRef.current = true;
    setIsGenerating(true);
    setError(null);
    setErrorDetails(null);

    try {
      const result = await storyApi.generateChapter(playthroughId, choice);
      return result;
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          || t.storyReader.generationErrorFallback
        : err instanceof Error ? err.message : t.storyReader.generationErrorFallback;
      setError(message);
      console.error('Chapter generation error:', err);
      return null;
    } finally {
      isGeneratingRef.current = false;
      setIsGenerating(false);
    }
  }, [t]);

  const generateChapterStream = useCallback((playthroughId: string, choice: ChoiceSelection): Promise<GenerateChapterResponse | null> => {
    // Busy guard: refuse instead of superseding — aborting the in-flight
    // generation server-side leaves a failed chapter behind.
    if (isGeneratingRef.current) return Promise.resolve(null);
    isGeneratingRef.current = true;
    setIsGenerating(true);
    setIsStreaming(true);
    setStreamingText('');
    setStreamPhase('writing');
    setError(null);
    setErrorDetails(null);
    setGenerationState(null);

    return new Promise((resolve) => {
      pendingResolveRef.current = resolve;
      const { cancel } = storyApi.generateChapterStream(playthroughId, choice, {
        onToken: (token) => {
          // Tokens only flow during Pass 1 — self-heal the phase even if a
          // phase SSE was missed/reordered.
          setStreamPhase('writing');
          setStreamingText((prev) => prev + token);
        },
        onPhase: (phase) => {
          setStreamPhase(phase);
        },
        onComplete: (data) => {
          isGeneratingRef.current = false;
          setIsGenerating(false);
          setIsStreaming(false);
          setStreamPhase('');
          settlePending(data);
        },
        onError: (err, details) => {
          isGeneratingRef.current = false;
          setError(localizeStreamError(err));
          setErrorDetails(details ?? null);
          setIsGenerating(false);
          setIsStreaming(false);
          setStreamPhase('');
          settlePending(null);
        },
      });

      cancelRef.current = cancel;
    });
  }, [settlePending, localizeStreamError, setGenerationState]);

  const resumeChapter = useCallback((playthroughId: string): Promise<GenerateChapterResponse | null> => {
    // Busy guard (refuse, never supersede — see generateChapterStream).
    if (isGeneratingRef.current) return Promise.resolve(null);
    isGeneratingRef.current = true;
    setIsGenerating(true);
    setIsStreaming(true);
    setStreamingText('');
    setError(null);
    setErrorDetails(null);

    return new Promise((resolve) => {
      pendingResolveRef.current = resolve;
      const { cancel } = storyApi.resumeChapterStream(playthroughId, {
        onToken: (token) => {
          setStreamPhase('writing');
          setStreamingText((prev) => prev + token);
        },
        onPhase: (phase) => {
          setStreamPhase(phase);
        },
        onComplete: (data) => {
          isGeneratingRef.current = false;
          setIsGenerating(false);
          setIsStreaming(false);
          setStreamPhase('');
          setGenerationState(null);
          settlePending(data);
        },
        onError: (err, details) => {
          isGeneratingRef.current = false;
          setError(localizeStreamError(err));
          setErrorDetails(details ?? null);
          setIsGenerating(false);
          setIsStreaming(false);
          setStreamPhase('');
          settlePending(null);
        },
      });

      cancelRef.current = cancel;
    });
  }, [settlePending, localizeStreamError, setGenerationState]);

  const cancelStream = useCallback(() => {
    settlePending(null);
    cancelRef.current?.();
    cancelRef.current = null;
    isGeneratingRef.current = false;
    setIsGenerating(false);
    setIsStreaming(false);
    setStreamPhase('');
  }, [settlePending]);

  const retryChapter = useCallback(async (chapterId: string): Promise<GenerateChapterResponse | null> => {
    if (isGeneratingRef.current) return null;
    isGeneratingRef.current = true;
    setIsGenerating(true);
    setError(null);

    try {
      const result = await storyApi.retryChapter(chapterId);
      return result;
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          || t.storyReader.retryFailed
        : err instanceof Error ? err.message : t.storyReader.retryFailed;
      setError(message);
      console.error('Chapter retry error:', err);
      return null;
    } finally {
      isGeneratingRef.current = false;
      setIsGenerating(false);
    }
  }, [t]);

  const retryTools = useCallback(async (chapterId: string): Promise<GenerateChapterResponse | null> => {
    if (isGeneratingRef.current) return null;
    isGeneratingRef.current = true;
    setIsRetryingTools(true);
    setError(null);

    try {
      const result = await storyApi.retryChapterTools(chapterId);
      return result;
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          || t.storyReader.retryToolsFailed
        : err instanceof Error ? err.message : t.storyReader.retryToolsFailed;
      setError(message);
      console.error('Chapter retry tools error:', err);
      return null;
    } finally {
      isGeneratingRef.current = false;
      setIsRetryingTools(false);
    }
  }, [t]);

  const clearError = useCallback(() => {
    setError(null);
    setErrorDetails(null);
  }, []);

  return {
    isGenerating,
    isRetryingTools,
    isStreaming,
    streamingText,
    streamPhase,
    error,
    errorDetails,
    generationState,
    isAwaitingUser,
    generateChapter,
    generateChapterStream,
    retryChapter,
    retryTools,
    resumeChapter,
    setGenerationState,
    clearError,
    cancelStream,
  };
}
