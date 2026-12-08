import { Suspense, lazy, useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useChapterGeneration } from '../hooks/useChapterGeneration';
import { useSSE } from '../hooks/useSSE';
import { Spinner } from '../design-system/Spinner';
import { Button, Modal, ModalBody, ModalFooter } from '../design-system';
import * as storyApi from '../services/storyApi';
import * as playthroughApi from '../services/playthroughApi';
import { useStoryStore } from '../stores/storyStore';
import { useAuthStore } from '../stores/authStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useTranslation } from '../i18n';
import { Swords, Compass, ScrollText, Sparkles, Layers, RefreshCw } from 'lucide-react';
import type { CombatEncounter, Relationship, ConsequenceSeed } from '../services/playthroughApi';
import ChapterNav from '../components/ChapterNav';
import { showSuccess, showError } from '../lib/toast';
import { ConsequenceFlashback } from '../components/ConsequenceFlashback';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { LevelUpModal } from '../components/progression/LevelUpModal';
import { EventLogPanel } from '../components/EventLogPanel';
import { useProgression } from '../hooks/useProgression';
import { useWhispers } from '../hooks/useWhispers';
import type { Chapter, Choice } from '../types';
import type { EventLogEntry } from '../services/storyApi';

// Heavy subcomponents — lazy-loaded to keep initial StoryReaderPage chunk small.
const EntityDetailModal = lazy(() =>
  import('../components/EntityDetailModal').then((m) => ({ default: m.EntityDetailModal })),
);
type EntityData = import('../components/EntityDetailModal').EntityData;
const GamePanel = lazy(() => import('../components/game/GamePanel'));
const EchoList = lazy(() => import('../components/echoes/EchoList').then((m) => ({ default: m.EchoList })));
const WhispersModal = lazy(() => import('../components/whispers/WhispersModal').then((m) => ({ default: m.WhispersModal })));
const RelationshipWebModal = lazy(() =>
  import('../components/RelationshipWebModal').then((m) => ({ default: m.RelationshipWebModal })),
);
import { type EntityRef } from '../components/StoryContent';
import { 
  ProtagonistGuard, 
  ReaderHeader, 
  ReaderContent, 
  ReaderMobileNav 
} from '../components/story-reader';


interface ImageCompletedEvent {
  entityType?: string;
  entityId?: string;
  imageUrl?: string;
}

interface ChapterCompletedEvent {
  chapterIndex?: number;
  chapterId?: string;
}

interface CombatResolvedEvent {
  result?: string;
  combatEnded?: boolean;
}

interface LocationTravelEvent {
  skipped?: boolean;
  reason?: string;
  arrived?: boolean;
  departed?: boolean;
}

interface EntityUpdatedEvent {
  entityType?: string;
  entityId?: string;
  name?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toImageCompletedEvent(value: unknown): ImageCompletedEvent {
  return isRecord(value) ? {
    entityType: typeof value.entityType === 'string' ? value.entityType : undefined,
    entityId: typeof value.entityId === 'string' ? value.entityId : undefined,
    imageUrl: typeof value.imageUrl === 'string' ? value.imageUrl : undefined,
  } : {};
}

function toChapterCompletedEvent(value: unknown): ChapterCompletedEvent {
  return isRecord(value) ? {
    chapterIndex: typeof value.chapterIndex === 'number' ? value.chapterIndex : undefined,
    chapterId: typeof value.chapterId === 'string' ? value.chapterId : undefined,
  } : {};
}

function toCombatResolvedEvent(value: unknown): CombatResolvedEvent {
  return isRecord(value) ? {
    result: typeof value.result === 'string' ? value.result : undefined,
    combatEnded: typeof value.combatEnded === 'boolean' ? value.combatEnded : undefined,
  } : {};
}

function toLocationTravelEvent(value: unknown): LocationTravelEvent {
  return isRecord(value) ? {
    skipped: typeof value.skipped === 'boolean' ? value.skipped : undefined,
    reason: typeof value.reason === 'string' ? value.reason : undefined,
    arrived: typeof value.arrived === 'boolean' ? value.arrived : undefined,
    departed: typeof value.departed === 'boolean' ? value.departed : undefined,
  } : {};
}

function toEntityUpdatedEvent(value: unknown): EntityUpdatedEvent {
  if (!isRecord(value)) return {};
  // Backend emits { playthroughId, tool, result } — the display name lives
  // in the tool result (name / characterName), the kind in the tool name.
  const result = isRecord(value.result) ? value.result : {};
  return {
    entityType: typeof value.tool === 'string' ? value.tool : undefined,
    entityId: typeof value.entityId === 'string' ? value.entityId : undefined,
    name:
      (typeof result.name === 'string' ? result.name : undefined) ??
      (typeof result.characterName === 'string' ? result.characterName : undefined),
  };
}

export default function StoryReaderPage() {
  const t = useTranslation();
  const { worldId, playthroughId } = useParams<{ worldId: string; playthroughId: string }>();
  const navigate = useNavigate();
  
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [isLoadingState, setIsLoadingState] = useState(true);
  // Story-state load failed (transient): keep whatever chapters are already
  // on screen and offer a retry instead of blanking the reader.
  const [storyStateError, setStoryStateError] = useState(false);
  // True once the first fetchCharacters for this playthrough has settled
  // (success OR failure) — the protagonist guard must wait for it.
  const [charactersSettled, setCharactersSettled] = useState(false);
  // fetchCharacters FAILED: settled ≠ succeeded — showing the create-
  // protagonist guard on a transient 500 invited duplicate protagonists.
  const [charactersError, setCharactersError] = useState(false);
  // Whether the backend is actively generating (from GET /story/:id/state,
  // backed by the server's in-memory activeGenerations set). This survives a
  // page refresh / network drop: the backend keeps generating even after the
  // SSE client disconnects, so on F5 we can still detect and show the
  // "generating" state instead of losing the flow.
  const [backendGenerating, setBackendGenerating] = useState(false);
  const [isNewGame, setIsNewGame] = useState(false);
  const [currentChapterIdx, setCurrentChapterIdx] = useState(-1); // -1 = latest
  const [navOpen, setNavOpen] = useState(false);
  const [detailEntity, setDetailEntity] = useState<EntityData | null>(null);
  const [contextTokens, setContextTokens] = useState<number | null>(null);
  const [isSummarizingArc, setIsSummarizingArc] = useState(false);
  const [activeCombat, setActiveCombat] = useState<CombatEncounter | null>(null);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [consequences, setConsequences] = useState<ConsequenceSeed[]>([]);
  const consequencesRef = useRef<ConsequenceSeed[]>([]);
  useEffect(() => { consequencesRef.current = consequences; }, [consequences]);
  const [flashbackQueue, setFlashbackQueue] = useState<ConsequenceSeed[]>([]);
  const [isRelationshipModalOpen, setIsRelationshipModalOpen] = useState(false);
  const [gamePanelOpen, setGamePanelOpen] = useState(false);
  const [echoesOpen, setEchoesOpen] = useState(false);
  const [whispersOpen, setWhispersOpen] = useState(false);
  // Bumped after every post-generation reload so an open Memory tab refetches.
  const [memoryRefreshKey, setMemoryRefreshKey] = useState(0);

  const [eventLogOpen, setEventLogOpen] = useState(false);
  const [confirmSummarizeOpen, setConfirmSummarizeOpen] = useState(false);
  const [recentEvents, setRecentEvents] = useState<EventLogEntry[]>([]);
  const prevLevelRef = useRef<number | null>(null);
  const [levelUpModal, setLevelUpModal] = useState<{ show: boolean; newLevel: number; levelTitle?: string; xpToNext: number }>({
    show: false,
    newLevel: 0,
    xpToNext: 0,
  });
  
  const { isGenerating, isRetryingTools, isStreaming, streamingText, streamPhase, error, errorDetails, generationState, isAwaitingUser, generateChapterStream, retryChapter, retryTools, resumeChapter, setGenerationState, clearError } = useChapterGeneration();

  // Effective generating state: a local stream may be running (isGenerating)
  // OR the backend may still be generating after a refresh / dropped stream
  // (backendGenerating). Either way the reader must show the generating
  // overlay and keep polling until the chapter is persisted.
  const isGeneratingEffective = isGenerating || backendGenerating;
  // Prefer the live stream phase; fall back to the persisted phase so a
  // reconnected reader still shows a meaningful phase label.
  const effectiveStreamPhase = streamPhase || generationState?.currentPhase || 'writing';
  
  const characters = useStoryStore(s => s.characters);
  const items = useStoryStore(s => s.items);
  const specialItems = useStoryStore(s => s.specialItems);
  const organizations = useStoryStore(s => s.organizations);
  const fetchCharacters = useStoryStore(s => s.fetchCharacters);
  const fetchItems = useStoryStore(s => s.fetchItems);
  const fetchSpecialItems = useStoryStore(s => s.fetchSpecialItems);
  const fetchOrganizations = useStoryStore(s => s.fetchOrganizations);
  const fetchArcs = useStoryStore(s => s.fetchArcs);
  const fetchPlaythrough = useStoryStore(s => s.fetchPlaythrough);
  const playthrough = useStoryStore(s => s.currentPlaythrough);
  const invalidateCharacters = useStoryStore(s => s.invalidateCharacters);
  const invalidateItems = useStoryStore(s => s.invalidateItems);
  const invalidateSpecialItems = useStoryStore(s => s.invalidateSpecialItems);
  const invalidateOrganizations = useStoryStore(s => s.invalidateOrganizations);
  const token = useAuthStore(s => s.token ?? undefined);
  const contextWindow = useSettingsStore(s => s.settings?.aiSettings?.contextAgent?.contextWindow);
  const { progress, refetch: refetchProgress } = useProgression();

  const { data: whispersData, isLoading: whispersLoading, error: whispersError, markViewed: markWhispersViewed } = useWhispers(playthroughId);
  
  const protagonist = characters.find(c => c.role === 'protagonist') || null;
  const npcs = characters.filter(c => c.role === 'npc');
  const sortedNpcs = [...npcs].sort((a, b) => ((a.status || 'active') === 'active' ? 0 : 1) - ((b.status || 'active') === 'active' ? 0 : 1));
  const sortedItems = [...items].sort((a, b) => ((a.status || 'active') === 'active' ? 0 : 1) - ((b.status || 'active') === 'active' ? 0 : 1));
  const sortedSpecialItems = [...specialItems].sort((a, b) => ((a.status || 'active') === 'active' ? 0 : 1) - ((b.status || 'active') === 'active' ? 0 : 1));

  // The owning world id for links. `useParams` only carries a
  // `playthroughId` on `/play/:id`, so the world segment is resolved
  // from the fetched playthrough (display + exit target only — the
  // context bars themselves decide visibility from the URL).
  const resolvedWorldId =
    worldId ||
    (playthrough?.worldId && typeof playthrough.worldId === 'object'
      ? (playthrough.worldId as { _id: string })._id
      : playthrough?.worldId) ||
    '';
  
  const bottomRef = useRef<HTMLDivElement>(null);
  const isGeneratingRef = useRef(false);
  // Monotonic id bumped on every playthrough switch. Async loaders capture it
  // and drop stale responses so a slow request for the previous playthrough
  // cannot overwrite the new playthrough's state (switch race).
  const requestIdRef = useRef(0);

  useEffect(() => {
    isGeneratingRef.current = isGeneratingEffective;
  }, [isGeneratingEffective]);

  // Single source of truth for the game panel: the URL hash. The ContextBar
  // "Game" tab links to `#section-game`, the floating button writes the hash,
  // and closing clears it — so every entry point and `hashchange` agree.
  // NOTE: use history.pushState (not `location.hash = ...`) so the browser does
  // NOT scroll to the `#section-game` anchor — that anchor sits at the top of
  // the reader and jumped the user out of their reading position. pushState
  // updates the hash silently; we open the panel directly (no hashchange fires).
  const openGamePanel = () => {
    if (window.location.hash !== '#section-game') {
      window.history.pushState(null, '', `${window.location.pathname}${window.location.search}#section-game`);
    }
    setGamePanelOpen(true);
  };
  const closeGamePanel = () => {
    setGamePanelOpen(false);
    if (window.location.hash === '#section-game') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  useEffect(() => {
    const syncGamePanelFromHash = () => {
      setGamePanelOpen(window.location.hash === '#section-game');
    };
    syncGamePanelFromHash();
    window.addEventListener('hashchange', syncGamePanelFromHash);
    return () => window.removeEventListener('hashchange', syncGamePanelFromHash);
  }, []);

  const totalChapters = chapters.length;
  const isOnLatest = currentChapterIdx === -1 || currentChapterIdx >= totalChapters - 1;
  const latestChapterRaw = chapters.length > 0 ? chapters[totalChapters - 1]! : null;
  // While the next chapter is generating, its empty placeholder must not
  // become the readable chapter: keep showing the last chapter that has
  // content (streaming overlay appends after it) instead of collapsing the
  // reading column and jumping the layout.
  const readableLatest = [...chapters].reverse().find((ch) => ch.content?.trim()) ?? null;
  const latestChapter: Chapter | undefined =
    isGeneratingEffective && readableLatest && !latestChapterRaw?.content?.trim() ? readableLatest : latestChapterRaw ?? undefined;
  const activeChapter = isOnLatest ? latestChapter : chapters[currentChapterIdx];
  const isLatestFailed = latestChapter?.status === 'failed';
  // Tools-failed chapters now keep status 'generating' (demoted on error), so
  // key off toolsStatus alone rather than requiring status 'completed'.
  const isLatestToolsFailed = latestChapter?.toolsStatus === 'failed';
  const isToolsRunning = latestChapter?.toolsStatus === 'running' || latestChapter?.toolsStatus === 'pending';
  const showChoices = isOnLatest && !isGeneratingEffective && !isLatestFailed && !isLatestToolsFailed && choices.length > 0;

  const goToChapter = useCallback((idx: number) => {
    if (idx >= 0 && idx < totalChapters) {
      setCurrentChapterIdx(idx);
    }
  }, [totalChapters]);

  const goToLatest = useCallback(() => {
    setCurrentChapterIdx(-1);
  }, []);

  useEffect(() => {
    if (isGeneratingEffective) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isGeneratingEffective]);

  useEffect(() => {
    if (playthroughId) {
      const requestId = ++requestIdRef.current;
      // Clear reader-local state synchronously on switch — until the new
      // playthrough's loads land, the previous one's chapters/combat/choices
      // (and combat action buttons posting into the wrong encounter) must
      // never render under the new id.
      setChapters([]);
      setChoices([]);
      setActiveCombat(null);
      setRelationships([]);
      setConsequences([]);
      setFlashbackQueue([]);
      setDetailEntity(null);
      setGamePanelOpen(false);
      setCurrentChapterIdx(-1);
      setBackendGenerating(false);
      setContextTokens(null);
      setIsNewGame(false);
      setStoryStateError(false);
      setRecentEvents([]);
      reloadInFlightRef.current = null;
      loadStoryState(requestId);
      refreshGenerationState(requestId);
      fetchPlaythrough(playthroughId).catch(console.error);
      setCharactersSettled(false);
      setCharactersError(false);
      fetchCharacters(playthroughId)
        .then(() => {
          if (requestIdRef.current === requestId) setCharactersError(false);
        })
        .catch((err) => {
          console.error('Failed to load characters:', err);
          if (requestIdRef.current === requestId) setCharactersError(true);
        })
        .finally(() => {
          if (requestIdRef.current === requestId) setCharactersSettled(true);
        });
      fetchItems(playthroughId).catch(console.error);
      fetchSpecialItems(playthroughId).catch(console.error);
      loadRelationships(requestId);
      loadActiveCombat(requestId);
      loadConsequences(false, requestId);
      // Ping whispers activity so lastActiveAt is current for "days away" calculation
      import('../services/api').then(({ api }) =>
        api.post(`/playthroughs/${playthroughId}/whispers/activity`).catch(() => {})
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playthroughId]);

  // Load organizations once the owning world id is known, so clicking an
  // [[org:Name]] highlight in the prose can open its detail modal.
  useEffect(() => {
    if (resolvedWorldId && playthroughId) {
      fetchOrganizations(resolvedWorldId, playthroughId).catch(console.error);
    }
  }, [resolvedWorldId, playthroughId, fetchOrganizations]);

  useEffect(() => {
    if (!isGeneratingEffective || !playthroughId) return;

    const pollInterval = setInterval(async () => {
      if (!isGeneratingRef.current) return;

      try {
        const state = await storyApi.getStoryState(playthroughId);
        if (!isGeneratingRef.current) return;

        const backendBusy = Boolean(state.isGenerating);
        setBackendGenerating(backendBusy);

        const stateChapters: Chapter[] = state.chapters || (state.latestChapter ? [state.latestChapter] : []);

        if (!backendBusy) {
          // Backend is no longer generating — the chapter is persisted (or the
          // generation ended). Reload everything to show the result / final
          // status (completed, failed, or awaiting-user).
          clearError();
          await reloadAfterGeneration();
          return;
        }

        // Still generating: surface any partial content that has been written
        // and refresh the persisted phase/status for the overlay label.
        if (stateChapters.length > 0) {
          const latest = stateChapters[stateChapters.length - 1];
          if (latest?.content) {
            setChapters(stateChapters);
            setChoices(state.choices || []);
          }
        }
        await refreshGenerationState(requestIdRef.current);
        // Retry combat load on the poll tick — a transient failure at mount
        // must not hide an active encounter (backend suppresses choices
        // while combat runs, leaving an unexplained dead reader).
        await loadActiveCombat(requestIdRef.current);
      } catch { /* polling error is non-critical */ }
    }, 3000);

    return () => clearInterval(pollInterval);
    /* eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed
       only on isGeneratingEffective/playthroughId; the callbacks are read via
       refs / stable setters so the interval is not torn down every render. */
  }, [isGeneratingEffective, playthroughId]);

  const loadStoryState = async (requestId?: number) => {
    // Capture the CURRENT request id when the caller doesn't pass one (all
    // reload paths) — responses from a previous playthrough are then always
    // dropped instead of overwriting the new one's reader state.
    const rid = requestId ?? requestIdRef.current;
    try {
      setIsLoadingState(true);
      const state = await storyApi.getStoryState(playthroughId!);
      if (rid !== requestIdRef.current) return;
      
      if (state.chapters && state.chapters.length > 0) {
        setChapters(state.chapters);
        const latest = state.chapters[state.chapters.length - 1];
        if (latest.metadata?.contextTokens) {
          setContextTokens(latest.metadata.contextTokens);
        }
      } else if (state.latestChapter) {
        setChapters([state.latestChapter]);
        if (state.latestChapter.metadata?.contextTokens) {
          setContextTokens(state.latestChapter.metadata.contextTokens);
        }
      } else {
        setChapters([]);
      }
      
      setChoices(state.choices || []);
      setIsNewGame(state.isNewGame || false);
      setBackendGenerating(Boolean(state.isGenerating));
      setStoryStateError(false);
      // Refresh currentPlaythrough (currentNodeId/travelStatus move during
      // generation) without a full fetchPlaythrough reset of the slices.
      if (state.playthrough) {
        useStoryStore.setState({ currentPlaythrough: state.playthrough });
      }
    } catch (error) {
      if (rid !== requestIdRef.current) return;
      console.error('Failed to load story state:', error);
      // Keep whatever is already on screen (a transient reload failure must
      // not blank a chapter the user is reading) and surface a retry banner.
      // Only an initial load with nothing to show clears to the empty state.
      setStoryStateError(true);
      if (chapters.length === 0) {
        setChoices([]);
        setContextTokens(null);
      }
    } finally {
      if (rid === requestIdRef.current) {
        setIsLoadingState(false);
      }
    }
  };

  // Single-flight: stream-complete + SSE chapter:completed + a poll tick can
  // otherwise run three concurrent full reloads whose responses land out of
  // order (older snapshot last). Concurrent callers share one reload.
  const reloadInFlightRef = useRef<Promise<void> | null>(null);
  const reloadAfterGeneration = async (): Promise<void> => {
    if (!playthroughId) return;
    if (reloadInFlightRef.current) return reloadInFlightRef.current;
    const rid = requestIdRef.current;
    const run = (async () => {
      await Promise.all([
        loadStoryState(rid),
        fetchCharacters(playthroughId),
        fetchItems(playthroughId),
        fetchSpecialItems(playthroughId),
        fetchArcs(playthroughId),
        ...(resolvedWorldId ? [fetchOrganizations(resolvedWorldId, playthroughId)] : []),
        loadRelationships(rid),
        loadActiveCombat(rid),
        loadConsequences(true, rid),
        refetchProgress(),
        refreshGenerationState(rid),
      ]);
      if (rid === requestIdRef.current) {
        setCurrentChapterIdx(-1);
        setMemoryRefreshKey((k) => k + 1);
      }
    })();
    reloadInFlightRef.current = run;
    try {
      await run;
    } finally {
      if (reloadInFlightRef.current === run) reloadInFlightRef.current = null;
    }
  };

  useEffect(() => {
    if (progress && prevLevelRef.current !== null && progress.level > prevLevelRef.current) {
      setLevelUpModal({
        show: true,
        newLevel: progress.level,
        levelTitle: progress.levelTitle,
        xpToNext: progress.xpToNextLevel,
      });
    }
    if (progress) {
      prevLevelRef.current = progress.level;
    }
  }, [progress]);

  const loadRelationships = async (requestId?: number) => {
    if (!playthroughId) return;
    const rid = requestId ?? requestIdRef.current;
    try {
      const rels = await playthroughApi.listRelationships(playthroughId);
      if (rid !== requestIdRef.current) return;
      setRelationships(rels);
    } catch { /* non-critical */ }
  };

  const loadConsequences = async (isReload = false, requestId?: number) => {
    if (!playthroughId) return;
    const rid = requestId ?? requestIdRef.current;
    try {
      const freshConsequences = await playthroughApi.listConsequences(playthroughId);
      if (rid !== requestIdRef.current) return;
      
      if (isReload && consequencesRef.current.length > 0) {
        const newlyActivated = freshConsequences.filter(fresh => 
          fresh.activated && !consequencesRef.current.find(old => old._id === fresh._id && old.activated)
        );
        if (newlyActivated.length > 0) {
          setFlashbackQueue(newlyActivated);
        }
      }
      setConsequences(freshConsequences);
    } catch { /* non-critical */ }
  };

  const loadActiveCombat = async (requestId?: number) => {
    if (!playthroughId) return;
    const rid = requestId ?? requestIdRef.current;
    try {
      const combat = await playthroughApi.getActiveCombat(playthroughId);
      if (rid !== requestIdRef.current) return;
      setActiveCombat(combat);
    } catch { /* non-critical — retried on the next poll/reload */ }
  };

  useSSE(playthroughId, token, {
    onImageCompleted: async (payload) => {
      const event = toImageCompletedEvent(payload);
      const entity = event.entityType ?? t.storyReader.entityFallback;
      showSuccess(
        t.storyReader.toast.imageReady,
        t.storyReader.toast.imageReadyDesc.replace('{entity}', entity),
      );
      await Promise.all([invalidateCharacters(), invalidateItems(), invalidateSpecialItems(), invalidateOrganizations()]);
    },
    onChapterCompleted: async (payload) => {
      const event = toChapterCompletedEvent(payload);
      const index = typeof event.chapterIndex === 'number' ? String(event.chapterIndex + 1) : '?';
      showSuccess(
        t.storyReader.toast.chapterCompleted.replace('{index}', index),
        t.storyReader.toast.chapterCompletedDesc,
      );
      await reloadAfterGeneration();
    },
    onCombatResolved: async (payload) => {
      const event = toCombatResolvedEvent(payload);
      const resultKey = event.result as keyof typeof t.storyReader.combatResults | undefined;
      const result = (resultKey && t.storyReader.combatResults[resultKey]) || t.storyReader.combatResults.resolved;
      showSuccess(
        t.storyReader.toast.combatResolved,
        t.storyReader.toast.combatResolvedDesc.replace('{result}', result),
      );
      await Promise.all([loadActiveCombat(), invalidateCharacters(), loadStoryState()]);
    },
    onCombatInitiated: async () => {
      await loadActiveCombat();
    },
    onLocationTravel: async (payload) => {
      const event = toLocationTravelEvent(payload);
      if (event.skipped) {
        showError(
          t.storyReader.travelSkipped,
          event.reason
            ? t.storyReader.travelSkippedDesc.replace('{reason}', event.reason)
            : undefined,
        );
      }
      // Position/travel banner changed — refresh the playthrough header data.
      if (playthroughId) {
        void fetchPlaythrough(playthroughId).catch(() => {});
      }
    },
    onEntityUpdated: async (payload) => {
      const event = toEntityUpdatedEvent(payload);
      const name = event.name ?? event.entityType ?? t.storyReader.entityFallback;
      // Tools fire this per call during Pass 2 — toasting every one spams the
      // reader mid-generation. Invalidate silently; the completion reload
      // already refreshes everything with a single chapter toast.
      if (!isGeneratingRef.current) {
        showSuccess(
          t.storyReader.toast.entityUpdated,
          t.storyReader.toast.entityUpdatedDesc.replace('{name}', name),
        );
      }
      await Promise.all([
        invalidateCharacters(),
        invalidateItems(),
        invalidateSpecialItems(),
        invalidateOrganizations(),
        loadRelationships(),
      ]);
    },
    // Both handlers were declared by useSSE but never passed by the
    // reader (W2-S05). The LevelUpModal already exists — it just never
    // opened, because the only trigger was a poll that ran once on mount.
    onAchievementUnlock: async (payload) => {
      const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
      const name =
        typeof record.achievementName === 'string'
          ? record.achievementName
          : typeof record.title === 'string'
            ? record.title
            : null;
      showSuccess(
        t.storyReader.toast.achievementUnlocked,
        t.storyReader.toast.achievementUnlockedDesc.replace('{name}', name ?? '—'),
      );
      await refetchProgress();
    },
    onLevelUp: async (payload) => {
      const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
      const level = typeof record.newLevel === 'number' ? record.newLevel : null;
      const title = typeof record.levelTitle === 'string' ? record.levelTitle : undefined;
      const xpToNext = typeof record.xpToNextLevel === 'number' ? record.xpToNextLevel : 0;
      showSuccess(
        t.storyReader.toast.levelUp,
        t.storyReader.toast.levelUpDesc.replace('{level}', String(level ?? '?')),
      );
      if (level !== null) {
        // Open the modal immediately instead of waiting for the progress
        // poll; the effect below keeps it in sync for the non-SSE path.
        setLevelUpModal({ show: true, newLevel: level, levelTitle: title, xpToNext });
      }
      await refetchProgress();
    },
  });

  const handleChoiceSelect = async (choice: Choice | string) => {
    if (!playthroughId) return;
    const choiceText = typeof choice === 'string' ? choice : choice.text;
    clearError();
    setChoices([]);
    setIsNewGame(false);
    setCurrentChapterIdx(-1);
    // Save the freeform choice to the draft store so the user can resume
    // it after a refresh. Cleared on successful generation.
    if (choiceText && choiceText !== t.storyReader.beginStoryPrompt) {
      try {
        const { useDraftStore } = await import('../stores/draftStore');
        useDraftStore.getState().setChoice(playthroughId, choiceText);
      } catch {
        /* non-critical */
      }
    }
    // Send the FULL structured choice (type/travelTo/travelMode) — the
    // backend persists it on the generation state instead of re-matching
    // the text later (duplicate texts used to misapply travel/arc effects).
    const result = await generateChapterStream(playthroughId, choice);
    // Clear the saved choice only on success. A failed generation resolves
    // `null` (it does not throw) — keep the draft so the user can retry
    // without retyping their choice.
    if (result !== null) {
      try {
        const { useDraftStore } = await import('../stores/draftStore');
        useDraftStore.getState().clearChoice(playthroughId);
      } catch {
        /* non-critical */
      }
    }
    // Optimistically apply choices from the stream completion before reloading state.
    if (result?.chapter?.choices && result.chapter.choices.length > 0) {
      setChoices(result.chapter.choices);
    }
    await reloadAfterGeneration();
  };

  const handleBeginStory = async () => {
    if (!playthroughId) return;
    clearError();
    setIsNewGame(false);
    setChoices([]);
    setCurrentChapterIdx(-1);
    const result = await generateChapterStream(playthroughId, t.storyReader.beginStoryPrompt);
    // Optimistically apply choices from the stream completion before reloading state.
    if (result?.chapter?.choices && result.chapter.choices.length > 0) {
      setChoices(result.chapter.choices);
    }
    await reloadAfterGeneration();
  };

  const handleRetry = async () => {
    if (!latestChapter || !playthroughId) return;
    clearError();
    await retryChapter(latestChapter._id);
    await reloadAfterGeneration();
  };

  const handleRetryTools = async () => {
    if (!latestChapter || !playthroughId) return;
    clearError();
    await retryTools(latestChapter._id);
    await reloadAfterGeneration();
  };

  const refreshGenerationState = async (requestId?: number) => {
    if (!playthroughId) return;
    const rid = requestId ?? requestIdRef.current;
    try {
      const res = await storyApi.getGenerationState(playthroughId);
      if (rid !== requestIdRef.current) return;
      // Carry the backend stale flag onto the state so a `running` generation
      // abandoned by a server restart surfaces the Resume overlay.
      setGenerationState(res.state ? { ...res.state, stale: res.stale ?? false } : null);
      setRecentEvents(res.recentEvents || []);
    } catch { /* non-critical */ }
  };

  const handleResume = async () => {
    if (!playthroughId) return;
    clearError();
    const result = await resumeChapter(playthroughId);
    if (result?.chapter?.choices && result.chapter.choices.length > 0) {
      setChoices(result.chapter.choices);
    }
    await reloadAfterGeneration();
    await refreshGenerationState();
  };

  const handleViewLogs = () => {
    setEventLogOpen(true);
  };

  const handleChangeSettings = () => {
    navigate('/settings');
  };

  const handleSummarizeArc = () => {
    setConfirmSummarizeOpen(true);
  };

  const confirmSummarizeArc = async () => {
    setConfirmSummarizeOpen(false);
    if (!playthroughId || isSummarizingArc) return;
    setIsSummarizingArc(true);
    try {
      await storyApi.summarizeArc(playthroughId);
      showSuccess(t.toast.arcSummarized);
      await fetchArcs(playthroughId);
      await loadStoryState();
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { error?: string } } }).response?.data?.error || undefined
        : err instanceof Error ? err.message : undefined;
      showError(t.toast.arcSummarizeFailed, message);
    } finally {
      setIsSummarizingArc(false);
    }
  };

  const handleEntityClick = useCallback((entity: EntityRef) => {
    let opened = false;
    if (entity.type === 'char') {
      const char = characters.find(c => c.name === entity.name);
      if (char) { setDetailEntity({ type: 'character', data: char }); opened = true; }
    } else if (entity.type === 'item') {
      const item = items.find(i => i.name === entity.name);
      if (item) { setDetailEntity({ type: 'item', data: item }); opened = true; }
    } else if (entity.type === 'special') {
      const si = specialItems.find(s => s.name === entity.name);
      if (si) { setDetailEntity({ type: 'special', data: si }); opened = true; }
    } else if (entity.type === 'org') {
      const org = organizations.find(o => o.name === entity.name);
      if (org) { setDetailEntity({ type: 'organization', data: org }); opened = true; }
    }
    if (!opened) {
      // Silent no-op previously: the user clicked a highlight and nothing
      // happened (entity not in the loaded slices — e.g. organizations not
      // fetched yet, or an archived/renamed entity).
      showError(t.storyReader.entityNotFound.replace('{name}', entity.name));
    }
  }, [characters, items, specialItems, organizations, t]);

  if (isLoadingState && chapters.length === 0) {
    return <div className="max-w-7xl mx-auto p-8"><LoadingSkeleton variant="story" /></div>;
  }

  if (!isLoadingState && charactersSettled && !protagonist && charactersError) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 animate-fade-in">
        <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.06] p-6 text-center space-y-4">
          <p className="text-sm text-danger">{t.storyReader.loadStateFailed}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setCharactersError(false);
              setCharactersSettled(false);
              fetchCharacters(playthroughId!)
                .then(() => setCharactersError(false))
                .catch((err) => {
                  console.error('Failed to load characters:', err);
                  setCharactersError(true);
                })
                .finally(() => setCharactersSettled(true));
            }}
          >
            {t.storyReader.loadStateRetry}
          </Button>
        </div>
      </div>
    );
  }

  if (!isLoadingState && charactersSettled && !protagonist) {
    return (
      <ProtagonistGuard 
        worldId={resolvedWorldId} 
        playthroughId={playthroughId!} 
        onNavigate={navigate} 
      />
    );
  }

  return (
    <div className="flex bg-bg min-h-[calc(100vh-4rem)] relative">
      {/* Desktop Left rail — Chapter Navigation (200px at 1440, DESIGN.md §3.1).
          Sticky + height-capped so long generated prose scrolls in the center
          only and never drags the rail down with it. */}
      <div className="hidden lg:flex flex-col w-64 border-r border-line bg-surface-2/40 p-5 shrink-0 sticky top-16 h-[calc(100vh-4rem)] self-start overflow-y-auto">
        <h3 className="font-display text-sm text-ink mb-4 border-b border-line pb-3 uppercase tracking-wider">{t.storyReader.storyNavigation}</h3>
        
        <button
          onClick={() => navigate(`/playthroughs/${playthroughId}/map`)}
          className="mb-4 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent hover:text-accent font-semibold text-sm transition-colors duration-fast ease-standard min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Compass size={16} aria-hidden="true" />
          {t.map.title}
        </button>

        <ChapterNav
          chapters={chapters}
          goToChapter={goToChapter}
          isOnLatest={isOnLatest}
          currentChapterIdx={currentChapterIdx}
          totalChapters={totalChapters}
          contextTokens={contextTokens}
          contextWindow={contextWindow}
          handleSummarizeArc={handleSummarizeArc}
          isSummarizingArc={isSummarizingArc}
          isGenerating={isGeneratingEffective}
          t={t}
          activeChapter={activeChapter}
          isLatestFailed={isLatestFailed}
          isLatestToolsFailed={isLatestToolsFailed}
          isNewGame={isNewGame}
          handleBeginStory={handleBeginStory}
        />
      </div>

      {/* Center: Reading column */}
      <div className="flex-1 flex flex-col min-w-0">
        {activeChapter && !isNewGame && (
          <div className="max-w-[65ch] mx-auto w-full px-4 pt-8">
            <ReaderHeader
              currentChapterIdx={currentChapterIdx}
              totalChapters={totalChapters}
              isOnLatest={isOnLatest}
              onGoToChapter={goToChapter}
              onGoToLatest={goToLatest}
              chapterTitle={activeChapter ? t.storyNav.chapter + ' ' + (activeChapter.chapterIndex + 1) : undefined}
              onOpenNav={() => setNavOpen(true)}
              showSummaryHint={
                (contextTokens ?? 0) >= 0.7 * (contextWindow ?? 200_000) ||
                totalChapters >= 30
              }
              onSummarizeArc={handleSummarizeArc}
              isSummarizingArc={isSummarizingArc}
              isGenerating={isGeneratingEffective}
            />
          </div>
        )}
        
        {/* Hash anchor for the ContextBar's in-page "Game" tab. The panel is a
            reader drawer on mobile and a dock entry on desktop; opening it
            writes `#section-game` via history.pushState (no scroll), so this
            element is only a shareable/bookmarkable target, never scrolled to. */}
        <div id="section-game" className="scroll-mt-24" aria-hidden="true" />
        
        {storyStateError && (
          <div role="alert" className="mx-4 sm:mx-6 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/[0.06] px-4 py-3">
            <p className="text-sm text-danger">{t.storyReader.loadStateFailed}</p>
            <button
              type="button"
              onClick={() => void loadStoryState()}
              className="inline-flex items-center gap-2 rounded-xl bg-danger-soft hover:bg-danger-soft text-danger px-4 py-2 text-sm font-medium transition-colors min-h-[44px] focus-visible:ring-2 focus-visible:ring-accent"
            >
              <RefreshCw size={14} aria-hidden="true" />
              {t.storyReader.loadStateRetry}
            </button>
          </div>
        )}

        <ReaderContent
          isNewGame={isNewGame}
          chapters={chapters}
          activeChapter={activeChapter ?? null}
          latestChapter={latestChapter ?? null}
          isGenerating={isGeneratingEffective}
          isStreaming={isStreaming}
          streamingText={streamingText}
          streamPhase={effectiveStreamPhase}
          isOnLatest={isOnLatest}
          isLatestFailed={isLatestFailed}
          isLatestToolsFailed={isLatestToolsFailed}
          isToolsRunning={isToolsRunning}
          isRetryingTools={isRetryingTools}
          isAwaitingUser={isAwaitingUser}
          generationState={generationState}
          recentEvents={recentEvents}
          error={error}
          errorDetails={errorDetails}
          choices={choices}
          playthroughId={playthroughId!}
          activeCombat={activeCombat}
          showChoices={showChoices}
          onBeginStory={handleBeginStory}
          onEntityClick={handleEntityClick}
          onRetry={handleRetry}
          onRetryTools={handleRetryTools}
          onResume={handleResume}
          onViewLogs={handleViewLogs}
          onChangeSettings={handleChangeSettings}
          onChoiceSelect={handleChoiceSelect}
          onCombatUpdate={(updated) => setActiveCombat(updated)}
          onCombatEnd={() => { loadActiveCombat(); reloadAfterGeneration(); }}
          bottomRef={bottomRef}
        />
      </div>

      {/* Compact floating action dock — the four reader tools stay reachable
          by accessible name, but occupy one small token-based cluster instead
          of four wide stacked bars (21st Dock structure, no new deps). */}
      <div
        className="fixed bottom-20 right-3 z-30 flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface/95 p-2 shadow-[var(--shadow-2)] backdrop-blur-sm sm:bottom-4 sm:right-4"
        role="toolbar"
        aria-label={t.context.playthroughTools}
      >
        <button
          type="button"
          onClick={openGamePanel}
          aria-haspopup="dialog"
          aria-label={t.storyReader.rpgPanel}
          title={t.storyReader.rpgPanel}
          className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-2 transition-colors duration-fast ease-standard hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Swords size={18} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setEventLogOpen(true)}
          aria-haspopup="dialog"
          aria-label={t.eventLog.title}
          title={t.eventLog.title}
          className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-2 transition-colors duration-fast ease-standard hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ScrollText size={18} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setEchoesOpen(true)}
          aria-haspopup="dialog"
          aria-label={t.echoes.indicatorTitle}
          title={t.echoes.indicatorTitle}
          className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-2 transition-colors duration-fast ease-standard hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Layers size={18} aria-hidden="true" />
        </button>

        {Boolean(playthrough?.lastActiveAt) && (
          <button
            type="button"
            onClick={() => setWhispersOpen(true)}
            aria-haspopup="dialog"
            aria-label={t.whispers.title}
            title={t.whispers.title}
            className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-ink-2 transition-colors duration-fast ease-standard hover:bg-accent-soft hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Sparkles size={18} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Mobile navigation and drawers */}
      <ReaderMobileNav
        navOpen={navOpen}
        setNavOpen={setNavOpen}
        chapters={chapters}
        goToChapter={goToChapter}
        isOnLatest={isOnLatest}
        currentChapterIdx={currentChapterIdx}
        totalChapters={totalChapters}
        contextTokens={contextTokens}
        contextWindow={contextWindow}
        handleSummarizeArc={handleSummarizeArc}
        isSummarizingArc={isSummarizingArc}
        isGenerating={isGeneratingEffective}
        activeChapter={activeChapter}
        isLatestFailed={isLatestFailed}
        isLatestToolsFailed={isLatestToolsFailed}
        isNewGame={isNewGame}
        handleBeginStory={handleBeginStory}
      />

      {/* Panels + modals. The playthrough map / event log / game panel are
          opened from the PlaythroughContextBar (W1-S03) and the mobile
          context action bar — the three old floating buttons duplicated
          those entries and stacked on top of each other at ≤390px. */}
      <Suspense fallback={<div className="fixed inset-0 z-40 flex items-center justify-center bg-bg/60"><Spinner size="lg" /></div>}>
        <GamePanel
          isOpen={gamePanelOpen}
          onClose={closeGamePanel}
          worldId={resolvedWorldId}
          playthroughId={playthroughId!}
          protagonist={protagonist}
          sortedNpcs={sortedNpcs}
          sortedItems={sortedItems}
          sortedSpecialItems={sortedSpecialItems}
          characters={characters}
          relationships={relationships}
          setDetailEntity={setDetailEntity}
          setIsRelationshipModalOpen={setIsRelationshipModalOpen}
          t={t}
          memoryRefreshKey={memoryRefreshKey}
        />

        <EntityDetailModal entity={detailEntity} onClose={() => setDetailEntity(null)} />

        <RelationshipWebModal
          isOpen={isRelationshipModalOpen}
          onClose={() => setIsRelationshipModalOpen(false)}
          relationships={relationships}
          characters={characters}
        />
      </Suspense>

      <ConsequenceFlashback consequences={flashbackQueue} />

      {/* Echo detail — opened from the ContextDock chip (W2-S06 mounts the
          full list here; the chip entry is already wired in W2-S01). */}
      <Suspense fallback={<Spinner size="md" />}>
        <EchoList
          isOpen={echoesOpen}
          onClose={() => setEchoesOpen(false)}
          playthroughId={playthroughId!}
          currentChapterIndex={totalChapters}
        />
        <WhispersModal
          isOpen={whispersOpen}
          whispers={whispersData?.whispers ?? []}
          daysAway={whispersData?.daysAway ?? 0}
          isLoading={whispersLoading}
          error={whispersError}
          onClose={() => setWhispersOpen(false)}
          onContinue={() => {
            setWhispersOpen(false);
            markWhispersViewed();
          }}
        />
      </Suspense>

      <EventLogPanel
        playthroughId={playthroughId!}
        isOpen={eventLogOpen}
        onClose={() => setEventLogOpen(false)}
      />

      <LevelUpModal
        isOpen={levelUpModal.show}
        newLevel={levelUpModal.newLevel}
        levelTitle={levelUpModal.levelTitle}
        xpRequiredForNext={levelUpModal.xpToNext}
        onClose={() => setLevelUpModal(prev => ({ ...prev, show: false }))}
      />

      <Modal
        open={confirmSummarizeOpen}
        onClose={() => setConfirmSummarizeOpen(false)}
        title={t.storyReader.summarizeArc}
        description={t.storyReader.summarizeArcDesc}
      >
        <ModalBody>
          <p className="text-sm text-ink-2">{t.storyReader.confirmSummarize}</p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setConfirmSummarizeOpen(false)}>
            {t.eventLog.cancel}
          </Button>
          <Button variant="primary" size="sm" onClick={() => void confirmSummarizeArc()}>
            {t.storyReader.summarizeArc}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
