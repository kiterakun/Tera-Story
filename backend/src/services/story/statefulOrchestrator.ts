import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Character } from '../../models/Character';
import { Item } from '../../models/Item';
import { SpecialItem } from '../../models/SpecialItem';
import { Organization } from '../../models/Organization';
import { MapNode, visibleMapNodeFilter } from '../../models/MapNode';
import { ConsequenceSeed } from '../../models/ConsequenceSeed';
import { CombatEncounter } from '../../models/CombatEncounter';
import { Echo } from '../../models/Echo';
import { User } from '../../models/User';
import { UserSettings } from '../../models/UserSettings';
import { World } from '../../models/World';
import { createUserProviderRegistry } from '../../providers/registry';
import { resolveContextWindow } from '../modelCheckService';
import { runContextAgent } from '../../agents/contextAgent';
import { buildWorldSnapshot } from './worldSnapshot';
import { buildMovementGraph, reachableWithin } from './movementGraph';
import { buildArcExcerpt } from './arcSummary';
import { DEFAULT_MOVEMENT, type IMovement } from '../../types/character.types';
import { runWriterAgent } from '../../agents/writerAgent';
import { emit } from '../sseManager';
import { prepareChapterGeneration } from './chapterPreparation';
import { applyPostChapterEffects } from './postChapterEffects';
import * as stateService from '../chapterGenerationStateService';
import { withAgentRetry } from '../agentRetryService';
import { logEvent } from '../eventLogService';
import type { IChapterDocument } from '../../models/Chapter';
import { ChapterGenerationState } from '../../models/ChapterGenerationState';
import type { GenerationPhase, IChapterGenerationStateDocument } from '../../models/ChapterGenerationState';

export interface GenerationCallbacks {
  onToken?: (token: string) => void;
  onToolsStart?: () => void;
  onToolsComplete?: () => void;
  /** Client disconnect/cancel — aborts in-flight LLM streams. */
  signal?: AbortSignal;
}

const PHASE_ORDER: GenerationPhase[] = [
  'context',
  'writing',
  'tools',
  'post_effects',
  'travel',
  'complete',
];

async function loadUserSettings(userId: string) {
  let settings = await UserSettings.findOne({ userId });
  if (!settings) {
    settings = await UserSettings.create({
      userId,
      language: 'en',
      theme: 'dark',
      aiSettings: {
        contextAgent: { provider: 'openai', model: 'gpt-4o' },
        writerAgent: { provider: 'openai', model: 'gpt-4o' },
        supportAgent: { provider: 'openai', model: 'gpt-4o' },
        imageAgent: { provider: 'openai', model: 'dall-e-3' },
      },
    });
  }
  return settings;
}

function getNextPhase(phase: GenerationPhase): GenerationPhase | null {
  const idx = PHASE_ORDER.indexOf(phase);
  return idx >= 0 && idx < PHASE_ORDER.length - 1 ? PHASE_ORDER[idx + 1]! : null;
}

/**
 * The most recent ACTUAL context size (input tokens) recorded for any chapter
 * in this arc — i.e. the real size the context agent produced last time, NOT an
 * estimate. Returns null when no chapter in the arc has a recorded size yet.
 */
async function getLastArcContextTokens(arcId: string): Promise<number | null> {
  const last = await Chapter.findOne({
    arcId,
    'metadata.contextTokens': { $exists: true, $ne: null },
  })
    .sort({ chapterIndex: -1 })
    .select('metadata.contextTokens')
    .lean();
  const tokens = last?.metadata?.contextTokens;
  return typeof tokens === 'number' ? tokens : null;
}

async function log(
  playthroughId: string,
  userId: string,
  type: Parameters<typeof logEvent>[0]['type'],
  severity: Parameters<typeof logEvent>[0]['severity'],
  title: string,
  options: { chapterId?: string; language?: string; details?: Record<string, unknown>; source?: string } = {}
) {
  await logEvent({
    playthroughId,
    chapterId: options.chapterId,
    userId,
    type,
    severity,
    source: options.source ?? 'statefulOrchestrator',
    title,
    description: '',
    details: options.details,
    language: options.language ?? 'en',
  });
}

async function runContextPhase(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
  registry: ReturnType<typeof createUserProviderRegistry>,
  settings: { language: string },
  snapshot: import('../../types/agent.types').IWorldSnapshot,
  signal?: AbortSignal,
): Promise<import('../../types/agent.types').IContextOutput> {
  if (state.contextOutput) {
    return state.contextOutput;
  }

  const result = await withAgentRetry(
    async () => {
      const contextHandle = registry.getContextModel();
      const output = await runContextAgent({
        playthroughId: state.playthroughId.toString(),
        currentArcId: state.arcId.toString(),
        playerChoice: state.playerChoice,
        userId: state.userId.toString(),
        model: contextHandle.model,
        providerOptions: contextHandle.providerOptions,
        language: settings.language,
        snapshot,
        signal,
      });
      // Cache INSIDE the retried operation: completePhase runs only after the
      // operation returns, so a crash after completing the phase but before
      // caching would leave a completed phase with no context output.
      await stateService.cacheContextOutput(state._id.toString(), output);
      return output;
    },
    {
      stateId: state._id.toString(),
      phase: 'context',
      playthroughId: state.playthroughId.toString(),
      chapterId: state.chapterId.toString(),
      userId: state.userId.toString(),
      language: settings.language,
      provider: state.modelSnapshot.contextAgent.provider,
      model: state.modelSnapshot.contextAgent.model,
    }
  );

  if (result.usage) {
    await Chapter.findByIdAndUpdate(chapter._id, {
      'metadata.contextTokens': result.usage.inputTokens,
    });
  }
  await log(
    state.playthroughId.toString(),
    state.userId.toString(),
    'context_agent_completed',
    'success',
    'Context agent completed',
    { chapterId: chapter._id.toString(), language: settings.language, details: { tokens: result.usage?.inputTokens } }
  );

  return result;
}

async function runWritingPhase(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
  contextOutput: import('../../types/agent.types').IContextOutput,
  registry: ReturnType<typeof createUserProviderRegistry>,
  settings: { language: string },
  callbacks: GenerationCallbacks,
  playthroughWorldId: string,
  snapshot: import('../../types/agent.types').IWorldSnapshot,
): Promise<{ text: string; usage?: { totalTokens: number; promptTokens: number; completionTokens: number } }> {
  // Prose cached inside the retried operation (below): a crash after the
  // phase completed in DB but before bookkeeping finished must not re-stream
  // different prose on resume.
  if (state.cachedProse) {
    await Chapter.findByIdAndUpdate(chapter._id, {
      content: state.cachedProse,
      toolsStatus: 'pending',
    });
    return { text: state.cachedProse };
  }
  // Reset chapter if resuming a failed writing phase
  if (chapter.content) {
    await Chapter.findByIdAndUpdate(chapter._id, {
      content: '',
      status: 'generating',
      toolsStatus: 'pending',
    });
  }

  const result = await withAgentRetry(
    async () => {
      const writerHandle = registry.getWriterModel();
      const output = await runWriterAgent({
        contextOutput,
        snapshot,
        playthroughId: state.playthroughId.toString(),
        arcId: state.arcId.toString(),
        chapterId: chapter._id.toString(),
        worldId: playthroughWorldId,
        userId: state.userId.toString(),
        model: writerHandle.model,
        providerOptions: writerHandle.providerOptions,
        language: settings.language,
        // Prose only — Pass 2 runs exclusively in the tools phase. Running it
        // here too doubled the LLM call and made tools failures look like
        // writing failures (resume then rewrote already-saved prose).
        proseOnly: true,
        signal: callbacks.signal,
        onToken: callbacks.onToken,
      });
      // Cache prose INSIDE the retried operation (mirrors cacheContextOutput):
      // if completePhase fails after this returns, the retry reuses this text
      // instead of streaming a different chapter.
      try {
        await ChapterGenerationState.findByIdAndUpdate(state._id, {
          $set: { cachedProse: output.text },
        });
      } catch (cacheErr) {
        console.error('[StatefulOrchestrator] Failed to cache prose (continuing):', cacheErr);
      }
      return output;
    },
    {
      stateId: state._id.toString(),
      phase: 'writing',
      playthroughId: state.playthroughId.toString(),
      chapterId: chapter._id.toString(),
      userId: state.userId.toString(),
      language: settings.language,
      provider: state.modelSnapshot.writerAgent.provider,
      model: state.modelSnapshot.writerAgent.model,
    }
  );

  await log(
    state.playthroughId.toString(),
    state.userId.toString(),
    'writer_pass1_completed',
    'success',
    `Chapter written — ${result.text.length} characters`,
    { chapterId: chapter._id.toString(), language: settings.language, details: { contentLength: result.text.length } }
  );

  return result;
}

async function runToolsPhase(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
  contextOutput: import('../../types/agent.types').IContextOutput,
  registry: ReturnType<typeof createUserProviderRegistry>,
  settings: { language: string },
  callbacks: GenerationCallbacks,
  playthroughWorldId: string,
  snapshot: import('../../types/agent.types').IWorldSnapshot,
): Promise<void> {
  const chapterId = chapter._id.toString();
  const playthroughId = state.playthroughId;

  // Idempotent attempt cleanup — run INSIDE every retried attempt, not just
  // once before the loop: a failed Pass 2 attempt may have created entities,
  // activated consequences, resolved echoes, or created map nodes, and the
  // retry must start from the pre-chapter state (its prompt blocks come from
  // the stale pre-chapter context output).
  const cleanupAttempt = async (): Promise<void> => {
    const [specialDeleted] = await Promise.all([
      SpecialItem.deleteMany({ playthroughId, createdInChapterId: chapterId }),
      Character.deleteMany({ playthroughId, createdInChapterId: chapterId }),
      Item.deleteMany({ playthroughId, createdInChapterId: chapterId }),
      Organization.deleteMany({ playthroughId, createdInChapterId: chapterId }),
      // ConsequenceSeed: delete seeds triggered by this chapter (re-created on retry)
      ConsequenceSeed.deleteMany({ playthroughId, triggerChapterId: chapterId }),
      // Map nodes created by this chapter's tools (re-created on retry)
      MapNode.deleteMany({ playthroughId, createdInChapterId: chapterId }),
      // CombatEncounter: delete encounters for this chapter (re-created on retry)
      CombatEncounter.deleteMany({ playthroughId, chapterId }),
    ]);
    // Seeds ACTIVATED by this chapter become activatable again.
    await ConsequenceSeed.updateMany(
      { playthroughId, activatedInChapterId: chapterId, activated: true },
      { $set: { activated: false }, $unset: { activatedInChapterId: '' } },
    );
    // Echoes resolved during this chapter's attempts (resolvedAt can only fall
    // inside this generation window — chapters generate sequentially) reopen.
    await Echo.updateMany(
      { playthroughId, resolvedAt: { $gte: chapter.createdAt } },
      { $set: { status: 'planted' }, $unset: { narrative: '', resolvedAt: '' } },
    );
    // The summarizeArc tool may have closed this chapter's arc and opened the
    // next one during a failed attempt — undo both so the retry re-derives
    // the arc ending from fresh prose instead of keeping a stale summary
    // (and a prematurely opened next arc) from the discarded attempt. Signal:
    // the empty successor arc was created after this chapter's placeholder
    // (the tool ran inside this generation), unlike a pre-existing successor.
    const arcDoc = await Arc.findById(state.arcId).select('status arcIndex').lean();
    if (arcDoc?.status === 'completed') {
      const successor = await Arc.findOne({ playthroughId, arcIndex: arcDoc.arcIndex + 1, status: 'active' })
        .select('_id createdAt')
        .lean();
      if (
        successor &&
        successor.createdAt >= chapter.createdAt &&
        (await Chapter.countDocuments({ arcId: successor._id })) === 0
      ) {
        await Arc.findByIdAndUpdate(state.arcId, { $set: { status: 'active' }, $unset: { summary: '' } });
        await Arc.findByIdAndDelete(successor._id);
      }
    }
    // createSpecialItem incremented the profile counter per creation; undo the
    // deleted attempt's increments so retries do not double-count.
    if (specialDeleted.deletedCount > 0) {
      await User.findByIdAndUpdate(state.userId, {
        $inc: { totalSpecialItems: -specialDeleted.deletedCount },
      });
    }
    await Chapter.findByIdAndUpdate(chapter._id, {
      choices: [],
      toolsStatus: 'running',
    });
  };

  const handleToolCall = (toolName: string, result: unknown) => {
    log(
      state.playthroughId.toString(),
      state.userId.toString(),
      'phase_completed',
      'success',
      `Tool executed: ${toolName}`,
      {
        chapterId,
        language: settings.language,
        source: 'writerAgent',
        details: { toolName, result },
      }
    ).catch((err) => console.error('[StatefulOrchestrator] Tool log failed:', err));
  };

  await withAgentRetry(
    async () => {
      await cleanupAttempt();
      const writerHandle = registry.getWriterModel();
      const toolsOutput = await runWriterAgent({
        contextOutput,
        snapshot,
        playthroughId: state.playthroughId.toString(),
        arcId: state.arcId.toString(),
        chapterId,
        worldId: playthroughWorldId,
        userId: state.userId.toString(),
        model: writerHandle.model,
        providerOptions: writerHandle.providerOptions,
        language: settings.language,
        skipPass1: true,
        signal: callbacks.signal,
        onToolsStart: callbacks.onToolsStart,
        onToolsComplete: callbacks.onToolsComplete,
        onToolCall: handleToolCall,
      });
      if (toolsOutput.usage && toolsOutput.usage.totalTokens > 0) {
        await Chapter.findByIdAndUpdate(chapter._id, {
          $inc: {
            'metadata.writerTokens': toolsOutput.usage.totalTokens,
            'metadata.writerPromptTokens': toolsOutput.usage.promptTokens,
            'metadata.writerCompletionTokens': toolsOutput.usage.completionTokens,
          },
        });
      }
    },
    {
      stateId: state._id.toString(),
      phase: 'tools',
      playthroughId: state.playthroughId.toString(),
      chapterId,
      userId: state.userId.toString(),
      language: settings.language,
      provider: state.modelSnapshot.writerAgent.provider,
      model: state.modelSnapshot.writerAgent.model,
    }
  );

  await log(
    state.playthroughId.toString(),
    state.userId.toString(),
    'writer_pass2_completed',
    'success',
    'Game state updated',
    { chapterId, language: settings.language }
  );

  // Populate the chapter's denormalized "new entities" snapshot from the
  // entities the tools phase actually created for this chapter. These arrays
  // were previously never written (always empty); readers/consumers that show
  // "what this chapter introduced" relied on them. Idempotent: the tools phase
  // deletes and recreates these entities on retry, so re-deriving here is safe.
  const [newCharacters, newItems, newSpecialItems] = await Promise.all([
    Character.find({ playthroughId: state.playthroughId, createdInChapterId: chapterId })
      .select('name description role')
      .lean(),
    Item.find({ playthroughId: state.playthroughId, createdInChapterId: chapterId })
      .select('name description rarity')
      .lean(),
    SpecialItem.find({ playthroughId: state.playthroughId, createdInChapterId: chapterId })
      .select('name description category rarity')
      .lean(),
  ]);
  await Chapter.findByIdAndUpdate(chapter._id, {
    newCharacters,
    newItems,
    newSpecialItems,
  });
}

async function runPostEffectsPhase(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
  content: string,
  playthroughWorldId: string,
  settings: { language: string }
): Promise<void> {
  await withAgentRetry(
    async () => {
      await applyPostChapterEffects({
        userId: state.userId.toString(),
        playthroughId: state.playthroughId.toString(),
        worldId: playthroughWorldId,
        chapterId: chapter._id.toString(),
        chapterIndex: chapter.chapterIndex,
        playerChoice: state.playerChoice,
        chosenChoiceType: state.chosenChoiceType,
        content,
        stateId: state._id.toString(),
        language: settings.language,
      });
    },
    {
      stateId: state._id.toString(),
      phase: 'post_effects',
      playthroughId: state.playthroughId.toString(),
      chapterId: chapter._id.toString(),
      userId: state.userId.toString(),
      language: settings.language,
    }
  );
}

/**
 * Resolve the choice that opened this chapter from the latest COMPLETED
 * chapter before it. Structured fields stored on the generation state win;
 * otherwise fall back to exact-text matching (legacy clients/states).
 * Failed placeholders at index-1 must not poison this lookup.
 */
async function resolveChosenChoice(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
): Promise<{ travelTo?: string; travelMode?: IMovement['mode'] } | null> {
  if (state.chosenTravelTo) {
    return {
      travelTo: state.chosenTravelTo,
      travelMode: state.chosenTravelMode as IMovement['mode'] | undefined,
    };
  }
  const prevChapter = await Chapter.findOne({
    playthroughId: state.playthroughId,
    chapterIndex: { $lt: chapter.chapterIndex },
    status: 'completed',
  })
    .sort({ chapterIndex: -1 })
    .select('choices')
    .lean();
  const selected = prevChapter?.choices?.find((c) => c.text === state.playerChoice);
  if (!selected?.travelTo) return null;
  return { travelTo: selected.travelTo, travelMode: selected.travelMode as IMovement['mode'] | undefined };
}

/** Effective current node id in the scoped graph; repairs + persists an invalid stored id. */
async function resolveEffectiveCurrentNode(
  playthrough: { _id: unknown; worldId: unknown; currentNodeId?: { toString(): string } | null },
  nodes: Array<{ _id: { toString(): string }; parentId?: { toString(): string } | null; level: number }>,
): Promise<string | null> {
  const ids = new Set(nodes.map((n) => n._id.toString()));
  const stored = playthrough.currentNodeId?.toString() ?? null;
  if (stored && ids.has(stored)) return stored;
  const top =
    nodes.find((n) => !n.parentId) ??
    nodes.reduce<(typeof nodes)[number] | null>(
      (best, n) => (best === null || n.level < best.level ? n : best),
      null,
    );
  const fallback = top?._id.toString() ?? nodes[0]?._id.toString() ?? null;
  if (fallback && fallback !== stored) {
    await Playthrough.findByIdAndUpdate(playthrough._id, { $set: { currentNodeId: fallback } });
    console.warn(
      `[Travel] currentNodeId ${stored ?? '(none)'} not in visible map — repaired to ${fallback}.`,
    );
  }
  return fallback;
}

/** Only playthrough-scoped nodes may have their status mutated by this playthrough's travel. */
async function markNodeStatusForPlaythrough(
  nodeId: string,
  playthroughId: string,
  status: string,
): Promise<void> {
  const node = await MapNode.findById(nodeId).select('playthroughId').lean();
  if (node?.playthroughId && node.playthroughId.toString() === playthroughId) {
    await MapNode.findByIdAndUpdate(nodeId, { $set: { status } });
  }
}

/**
 * Register departure for the choice that OPENED this chapter — BEFORE the
 * snapshot is built, so this chapter is generated as the journey chapter
 * (travelStatus visible to context/writer) and arrival completes at its end.
 *
 * Idempotent across resumes/retries: an already-pending journey is kept as
 * this chapter's journey. Returns a skip reason (unreachable/invalid) or
 * null; the reason is persisted on the generation state and emitted so the
 * client can tell the player instead of silently staying put.
 */
async function registerDepartureIfNeeded(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
): Promise<string | null> {
  const playthrough = await Playthrough.findById(state.playthroughId).lean();
  if (!playthrough) return 'Playthrough not found';

  const nodes = await MapNode.find(
    visibleMapNodeFilter(playthrough.worldId.toString(), state.playthroughId.toString()),
  ).lean();
  if (nodes.length === 0) return null;
  const graph = buildMovementGraph(nodes);
  const fromId = await resolveEffectiveCurrentNode(playthrough, nodes);
  if (!fromId) return null;

  const skip = async (reason: string): Promise<string> => {
    await ChapterGenerationState.findByIdAndUpdate(state._id, { $set: { travelSkippedReason: reason } });
    emit(state.playthroughId.toString(), 'location:travel', { skipped: true, reason });
    return reason;
  };

  // Already traveling (registered by a previous attempt of this chapter, or
  // left pending by an abandoned chapter): this chapter IS the journey.
  const pendingTo = playthrough.travelStatus?.toNodeId?.toString();
  if (pendingTo) {
    if (graph.has(pendingTo)) return null;
    // Destination vanished from the visible map — clear and fall through.
    await Playthrough.findByIdAndUpdate(state.playthroughId, { $set: { travelStatus: null } });
  }

  const chosen = await resolveChosenChoice(state, chapter);
  if (!chosen?.travelTo) return null;

  const dest = graph.get(chosen.travelTo);
  if (!dest) {
    return skip(`Travel destination "${chosen.travelTo}" is not in this story's visible map.`);
  }
  if (chosen.travelTo === fromId) return null; // already there — nothing to register

  const protagonist = await Character.findOne({
    playthroughId: state.playthroughId,
    role: 'protagonist',
  })
    .select('movement')
    .lean();
  const baseMove: IMovement = protagonist?.movement ?? DEFAULT_MOVEMENT;
  const move: IMovement = chosen.travelMode ? { ...baseMove, mode: chosen.travelMode } : baseMove;

  const reach = reachableWithin(fromId, move, graph);
  if (!reach.has(dest.id)) {
    return skip(
      `Destination ${dest.name ?? dest.id} is outside movement range (mode=${move.mode}, range=${move.range}${move.unit}).`,
    );
  }

  await Playthrough.findByIdAndUpdate(state.playthroughId, {
    $set: {
      travelStatus: { fromNodeId: fromId, toNodeId: dest.id, mode: move.mode },
      lastActiveAt: new Date(),
    },
  });
  if (fromId !== dest.id) {
    await markNodeStatusForPlaythrough(fromId, state.playthroughId.toString(), 'traveling');
  }
  emit(state.playthroughId.toString(), 'location:travel', {
    from: fromId,
    to: dest.id,
    mode: move.mode,
    departed: true,
  });
  return null;
}

async function runTravelPhase(
  state: IChapterGenerationStateDocument,
  chapter: IChapterDocument,
  settings: { language: string }
): Promise<void> {
  await withAgentRetry(
    async () => {
      const playthrough = await Playthrough.findById(state.playthroughId);
      if (!playthrough) throw new Error('Playthrough not found');

      const world = await World.findById(playthrough.worldId).lean();

      // ── Multiverse model (MapNode) — every world has a mapScale ──
      if (world) {
        // Arrive at the journey registered before this chapter's snapshot.
        // Departure is NOT handled here anymore (see registerDepartureIfNeeded):
        // registering at the end of the chapter that opens with the choice made
        // the following chapter narrate the same journey twice, and a phase
        // re-run could consume its own just-created departure as an arrival.
        // Idempotent: arrival clears travelStatus atomically with the move, so
        // a re-run finds nothing pending and does nothing.
        if (playthrough.travelStatus?.toNodeId) {
          const { fromNodeId, toNodeId } = playthrough.travelStatus;
          await Playthrough.findByIdAndUpdate(state.playthroughId, {
            $set: { currentNodeId: toNodeId, travelStatus: null, lastActiveAt: new Date() },
          });
          // Shared world-level nodes keep their own status — only this
          // playthrough's nodes are marked visited.
          if (fromNodeId) {
            await markNodeStatusForPlaythrough(fromNodeId.toString(), state.playthroughId.toString(), 'visited');
          }
          await markNodeStatusForPlaythrough(toNodeId.toString(), state.playthroughId.toString(), 'visited');
          emit(state.playthroughId.toString(), 'location:travel', {
            from: fromNodeId?.toString() ?? null,
            to: toNodeId.toString(),
            arrived: true,
          });
        }
        return;
      }
    },
    {
      stateId: state._id.toString(),
      phase: 'travel',
      playthroughId: state.playthroughId.toString(),
      chapterId: chapter._id.toString(),
      userId: state.userId.toString(),
      language: settings.language,
    }
  );
}

async function runGenerationFromState(
  state: IChapterGenerationStateDocument,
  callbacks: GenerationCallbacks,
  reloadSettings: boolean
): Promise<{ chapter: IChapterDocument; content: string }> {
  const chapter = await Chapter.findById(state.chapterId);
  if (!chapter) throw new Error('Chapter not found for generation state');

  const playthrough = await Playthrough.findById(state.playthroughId);
  if (!playthrough) throw new Error('Playthrough not found');

  // On manual resume, reload current user settings so model/provider changes apply.
  const settings = reloadSettings
    ? await loadUserSettings(state.userId.toString())
    : await UserSettings.findOne({ userId: state.userId });
  if (!settings) throw new Error('User settings not found');

  const registry = createUserProviderRegistry(settings.aiSettings);
  const language = settings.language;

  // Register the opening choice's travel BEFORE building the snapshot, so
  // agents generate this chapter as the journey (travelStatus in snapshot)
  // and arrival completes at this chapter's travel phase. Idempotent: an
  // already-pending journey (prior attempt) is kept as-is.
  await registerDepartureIfNeeded(state, chapter);

  // Build the deterministic snapshot once for this chapter (shared by context +
  // both writer passes). On resume, REUSE the persisted snapshot: the cached
  // context output was derived from it, and rebuilding would mix in mutations
  // from a partially-run tools phase.
  let snapshot = state.snapshot ?? undefined;
  if (!snapshot) {
    snapshot = await buildWorldSnapshot({
      playthroughId: state.playthroughId.toString(),
      playerChoice: state.playerChoice,
      language,
      arcId: state.arcId.toString(),
      chapterIndex: chapter.chapterIndex,
      chosenChoice: state.chosenChoiceType
        ? {
            type: state.chosenChoiceType,
            ...(state.chosenTravelTo ? { travelTo: state.chosenTravelTo } : {}),
            ...(state.chosenTravelMode ? { travelMode: state.chosenTravelMode } : {}),
          }
        : undefined,
    });
    try {
      await stateService.persistSnapshot(state._id.toString(), snapshot);
    } catch (persistErr) {
      console.error('[StatefulOrchestrator] Failed to persist snapshot (continuing in-memory):', persistErr);
    }
  }

  // Update running state snapshot for manual retries
  if (reloadSettings) {
    await stateService.incrementUserRetryCount(state._id.toString());
    await ChapterGenerationState.findByIdAndUpdate(state._id, {
      $set: { modelSnapshot: settings.aiSettings },
    });
    // Keep the in-memory copy in sync: preflight below reads
    // state.modelSnapshot — the stale lean copy would apply the PREVIOUS
    // model's context ceiling (blocking valid resumes / passing invalid ones).
    state.modelSnapshot = settings.aiSettings;
  }

  let contextOutput: import('../../types/agent.types').IContextOutput | undefined =
    state.contextOutput ?? undefined;
  let writerResult: { text: string; usage?: { totalTokens: number; promptTokens: number; completionTokens: number } } | undefined;

  // Start from current phase if resuming, otherwise context
  let phase: GenerationPhase = state.currentPhase;

  // Pre-flight: if the arc's last recorded (ACTUAL) context size already meets
  // the safe ceiling (70% of the model window), do NOT start another chapter —
  // force the user to summarize the arc or switch to a bigger-context model.
  // We never auto-summarize (it can drop context and hurt output quality).
  const contextWindow = resolveContextWindow(state.modelSnapshot.contextAgent);
  const needsContext = phase === 'context' || (state.currentPhase === 'context' && !stateService.isPhaseCompleted(state, 'context'));
  if (contextWindow && needsContext) {
    const cap = Math.floor(contextWindow * 0.7);
    const lastTokens = await getLastArcContextTokens(state.arcId.toString());
    if (lastTokens !== null && lastTokens >= cap) {
      const message =
        settings.language === 'vi'
          ? `Ngữ cảnh hiện tại (${lastTokens} token) đã đạt trần an toàn ${cap} token của model. Hãy tự tóm tắt Arc hoặc chuyển sang model có cửa sổ ngữ cảnh lớn hơn.`
          : `Current context (${lastTokens} tokens) has reached the safe ceiling (${cap}) for this model. Summarize the arc yourself or switch to a larger-context model.`;
      await stateService.failPhase(state._id.toString(), 'context', {
        message,
        code: 'arc_context_full',
        provider: state.modelSnapshot.contextAgent.provider,
        model: state.modelSnapshot.contextAgent.model,
      });
      throw new Error(message);
    }
  }

  // Writer-model preflight (rough estimate): Pass 1/Pass 2 prompts embed the
  // full snapshot + chapter prose on the WRITER model — a window that fits
  // the context model can still overflow the writer. Estimate from the
  // serialized snapshot (+ cached context output) at ~3.5 chars/token plus
  // output headroom; block at the same 70% ceiling.
  const writerWindow = resolveContextWindow(state.modelSnapshot.writerAgent);
  if (writerWindow && (phase === 'context' || phase === 'writing')) {
    const cap = Math.floor(writerWindow * 0.7);
    const estimated =
      Math.ceil(
        (JSON.stringify(snapshot).length + JSON.stringify(state.contextOutput ?? '').length) / 3.5,
      ) + 8000;
    if (estimated >= cap) {
      const message =
        settings.language === 'vi'
          ? `Ngữ cảnh ước tính của writer (~${estimated} token) đã đạt trần an toàn ${cap} token của model writer. Hãy tự tóm tắt Arc hoặc chuyển sang model writer có cửa sổ ngữ cảnh lớn hơn.`
          : `Estimated writer context (~${estimated} tokens) has reached the safe ceiling (${cap}) for the writer model. Summarize the arc yourself or switch the writer to a larger-context model.`;
      await stateService.failPhase(state._id.toString(), 'writing', {
        message,
        code: 'arc_context_full',
        provider: state.modelSnapshot.writerAgent.provider,
        model: state.modelSnapshot.writerAgent.model,
      });
      throw new Error(message);
    }
  }

  while (phase) {
    // A completed context phase without cached output (crash between
    // completePhase and cacheContextOutput) must re-run, not skip ahead and
    // die on the missing-context guard below.
    const contextCacheMissing = phase === 'context' && !state.contextOutput;
    if (stateService.isPhaseCompleted(state, phase) && phase !== 'complete' && !contextCacheMissing) {
      if (phase === 'context' && state.contextOutput) contextOutput = state.contextOutput;
      phase = getNextPhase(phase) ?? 'complete';
      continue;
    }

    if (phase === 'context') {
      contextOutput = await runContextPhase(state, chapter, registry, { language }, snapshot, callbacks.signal);
    } else if (phase === 'writing') {
      if (!contextOutput) throw new Error('Missing context output before writing phase');
      writerResult = await runWritingPhase(state, chapter, contextOutput, registry, { language }, callbacks, playthrough.worldId.toString(), snapshot);
    } else if (phase === 'tools') {
      if (!contextOutput) throw new Error('Missing context output before tools phase');
      await runToolsPhase(state, chapter, contextOutput, registry, { language }, callbacks, playthrough.worldId.toString(), snapshot);
    } else if (phase === 'post_effects') {
      const content = writerResult?.text ?? chapter.content;
      if (!content) throw new Error('Missing chapter content before post effects');
      await runPostEffectsPhase(state, chapter, content, playthrough.worldId.toString(), { language: settings.language });
    } else if (phase === 'travel') {
      await runTravelPhase(state, chapter, { language: settings.language });
    } else if (phase === 'complete') {
      break;
    }

    phase = getNextPhase(phase) ?? 'complete';
  }

  // Save writer token usage
  if (writerResult?.usage) {
    await Chapter.findByIdAndUpdate(chapter._id, {
      'metadata.writerTokens': writerResult.usage.totalTokens,
      'metadata.writerPromptTokens': writerResult.usage.promptTokens,
      'metadata.writerCompletionTokens': writerResult.usage.completionTokens,
    });
  }

  // The chapter becomes 'completed' only NOW — after tools/post-effects/
  // travel — so snapshot maturity, arc summaries and recent-chapter context
  // never treat a prose-only chapter as a finished beat.
  await Chapter.findByIdAndUpdate(chapter._id, { status: 'completed' });

  await stateService.completeGenerationState(state._id.toString());
  const updatedChapter = await Chapter.findById(chapter._id).lean();

  emit(state.playthroughId.toString(), 'chapter:completed', {
    playthroughId: state.playthroughId.toString(),
    chapterId: chapter._id.toString(),
    chapterIndex: chapter.chapterIndex,
    arcId: state.arcId.toString(),
  });

  await log(
    state.playthroughId.toString(),
    state.userId.toString(),
    'chapter_generation_completed',
    'success',
    `Chapter ${chapter.chapterIndex + 1} generated`,
    { chapterId: chapter._id.toString(), language, details: { chapterIndex: chapter.chapterIndex } }
  );

  return {
    chapter: updatedChapter ?? chapter,
    content: writerResult?.text ?? chapter.content ?? '',
  };
}

export async function generateChapter(
  playthroughId: string,
  playerChoice: string,
  userId: string,
  structuredChoice?: { type?: 'continue' | 'new_arc' | 'custom'; travelTo?: string; travelMode?: string }
): Promise<{ chapter: IChapterDocument; content: string }> {
  const prep = await prepareChapterGeneration(playthroughId, playerChoice, userId, structuredChoice);

  const state = await stateService.createGenerationState({
    playthroughId,
    chapterId: prep.chapter._id.toString(),
    arcId: prep.arc._id.toString(),
    userId,
    playerChoice,
    chosenChoiceType: prep.chosenChoice?.type,
    chosenTravelTo: prep.chosenChoice?.travelTo,
    chosenTravelMode: prep.chosenChoice?.travelMode,
    modelSnapshot: prep.settings.aiSettings,
  });

  await log(playthroughId, userId, 'chapter_generation_started', 'info', 'Chapter generation started', {
    chapterId: prep.chapter._id.toString(),
    language: prep.settings.language,
    details: { chapterIndex: prep.chapterCount },
  });

  try {
    return await runGenerationFromState(state, {}, false);
  } catch (err) {
    await handleGenerationError(state);
    throw err;
  }
}

export async function generateChapterStream(
  playthroughId: string,
  playerChoice: string,
  userId: string,
  onToken: (token: string) => void,
  onToolsStart?: () => void,
  onToolsComplete?: () => void,
  signal?: AbortSignal,
  structuredChoice?: { type?: 'continue' | 'new_arc' | 'custom'; travelTo?: string; travelMode?: string }
): Promise<{ chapter: IChapterDocument; content: string }> {
  const prep = await prepareChapterGeneration(playthroughId, playerChoice, userId, structuredChoice);

  const state = await stateService.createGenerationState({
    playthroughId,
    chapterId: prep.chapter._id.toString(),
    arcId: prep.arc._id.toString(),
    userId,
    playerChoice,
    chosenChoiceType: prep.chosenChoice?.type,
    chosenTravelTo: prep.chosenChoice?.travelTo,
    chosenTravelMode: prep.chosenChoice?.travelMode,
    modelSnapshot: prep.settings.aiSettings,
  });

  const callbacks: GenerationCallbacks = { onToken, onToolsStart, onToolsComplete, signal };

  await log(playthroughId, userId, 'chapter_generation_started', 'info', 'Chapter generation started (stream)', {
    chapterId: prep.chapter._id.toString(),
    language: prep.settings.language,
    details: { chapterIndex: prep.chapterCount },
  });

  try {
    return await runGenerationFromState(state, callbacks, false);
  } catch (err) {
    await handleGenerationError(state);
    throw err;
  }
}

async function resumeGenerationState(
  state: IChapterGenerationStateDocument,
  playthroughId: string,
  userId: string,
  callbacks: GenerationCallbacks,
): Promise<{ chapter: IChapterDocument; content: string }> {
  const playthrough = await Playthrough.findById(playthroughId);
  if (!playthrough) throw new Error('Playthrough not found');
  if (playthrough.userId.toString() !== userId) throw new Error('Unauthorized');

  if (state.status === 'running' && !stateService.isGenerationStale(state)) {
    throw new Error('Generation is already in progress');
  }
  if (state.status === 'running') {
    // Stale `running` = abandoned mid-phase (restart/crash) — safe to resume.
    console.warn(
      `[Resume] Generation state ${state._id} stuck in 'running' since ${state.updatedAt?.toISOString()}; treating as abandoned and resuming`,
    );
  }
  if (state.status === 'completed') throw new Error('Generation already completed');

  await log(playthroughId, userId, 'chapter_retried', 'info', 'User resumed chapter generation', {
    chapterId: state.chapterId.toString(),
    language: 'en',
    details: { failedPhase: state.error?.failedPhase, userRetryCount: state.userRetryCount + 1 },
  });

  // Reset ONLY an incomplete phase for retry. Unconditionally resetting the
  // current phase defeated completion-skip: a crash after completePhase but
  // before advancing currentPhase re-ran a finished phase (writing wipes and
  // regenerates prose; tools re-ran) even though the loop would have skipped it.
  const currentPhaseState = state.phases.find((p) => p.phase === state.currentPhase);
  if (currentPhaseState?.status !== 'completed') {
    await stateService.resetPhaseForRetry(state._id.toString(), state.currentPhase);
  }

  try {
    return await runGenerationFromState(state, callbacks, true);
  } catch (err) {
    // Reload state from DB before marking error, in case a sub-phase failed
    const freshState = await stateService.getGenerationStateByChapter(state.chapterId.toString());
    if (freshState) await handleGenerationError(freshState);
    throw err;
  }
}

export async function resumeChapter(
  playthroughId: string,
  userId: string,
  onToken?: (token: string) => void,
  onToolsStart?: () => void,
  onToolsComplete?: () => void,
  signal?: AbortSignal
): Promise<{ chapter: IChapterDocument; content: string }> {
  const state = await stateService.getLatestGenerationState(playthroughId);
  if (!state) throw new Error('No generation state found to resume');
  return resumeGenerationState(state, playthroughId, userId, { onToken, onToolsStart, onToolsComplete, signal });
}

async function handleGenerationError(
  state: IChapterGenerationStateDocument
): Promise<void> {
  const chapter = await Chapter.findById(state.chapterId).lean();
  if (!chapter) return;

  if (!chapter.content) {
    await Chapter.findByIdAndUpdate(chapter._id, { status: 'failed' });
  } else if (chapter.toolsStatus !== 'completed') {
    // Prose exists but the chapter never finished: demote to 'generating' so
    // it is not treated as a completed beat by snapshot/arc logic.
    await Chapter.findByIdAndUpdate(chapter._id, { status: 'generating', toolsStatus: 'failed' });
  }

  // Errors that escape per-phase retry handling (snapshot build, missing
  // context/content guards, DB/log failures) must not leave the generation
  // state in `running` — resume refuses those states forever.
  try {
    await stateService.markGenerationAwaitingUser(
      state._id.toString(),
      `Generation stopped during phase '${state.currentPhase}'`,
    );
  } catch (err) {
    console.error('[StatefulOrchestrator] Failed to mark generation awaiting_user:', err);
  }
}

// Convenience function for route-level retry compatibility
export async function retryChapter(
  chapterId: string,
  userId: string
): Promise<{ chapter: IChapterDocument; content: string }> {
  const chapter = await Chapter.findById(chapterId);
  if (!chapter) throw new Error('Chapter not found');
  // Resume THIS chapter's generation state — resuming "latest" could silently
  // restart a newer chapter's generation instead of the requested one.
  const state = await stateService.getGenerationStateByChapter(chapterId);
  const playthroughId = chapter.playthroughId.toString();
  if (!state) return resumeChapter(playthroughId, userId);
  return resumeGenerationState(state, playthroughId, userId, {});
}

export async function retryChapterTools(
  chapterId: string,
  userId: string
): Promise<{ chapter: IChapterDocument; content: string }> {
  return retryChapter(chapterId, userId);
}

export async function summarizeCurrentArc(
  playthroughId: string,
  userId: string
): Promise<{
  completedArc: {
    _id: import('mongoose').Types.ObjectId;
    title: string;
    arcIndex: number;
    summary: string;
  };
  newArc: {
    _id: import('mongoose').Types.ObjectId;
    title: string;
    arcIndex: number;
  };
}> {
  const playthrough = await Playthrough.findById(playthroughId);
  if (!playthrough) throw new Error('Playthrough not found');
  if (playthrough.userId.toString() !== userId) throw new Error('Unauthorized');

  const currentArc = await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 });
  if (!currentArc) throw new Error('No active arc found');

  const chapters = await Chapter.find({ arcId: currentArc._id, status: 'completed' })
    .sort({ chapterIndex: 1 })
    .select('content chapterIndex choices')
    .lean();

  if (chapters.length === 0) throw new Error('No chapters in current arc to summarize');

  const settings = await loadUserSettings(userId);
  const registry = createUserProviderRegistry(settings.aiSettings);

  const { streamText } = await import('ai');
  // Cap the prompt: newest-first allocation (buildArcExcerpt) so a long arc's
  // ending/climax is never the part dropped by the budget.
  const chapterTexts = [buildArcExcerpt(chapters as Array<{ content?: string; chapterIndex: number; choices?: Array<{ text: string; type?: string }> }>)];

  const summaryPrompt = `Summarize the following story arc into a concise narrative summary (2-4 paragraphs). Capture the key events, character developments, important decisions, and plot points. Each chapter may list the choices presented at its end — preserve the FINAL chapter's decision point and where it leaves the protagonist, since the next arc continues from there. This summary will be used as context for future chapters, so include all critically important information.\n\nLanguage: ${settings.language}\n\n${chapterTexts.join('\n---\n')}`;

  const contextHandle = registry.getContextModel();
  const result = streamText({
    model: contextHandle.model,
    providerOptions: contextHandle.providerOptions,
    system: 'You are a story analyst. Create concise but comprehensive arc summaries that preserve all important plot information. Respond with the summary text only, no JSON or formatting.',
    prompt: summaryPrompt,
    temperature: 0.3,
  });

  const summary = await result.text;

  // Atomic close: only the caller that flips active→completed proceeds to
  // open the next arc (double-click safe).
  const completedArc = await Arc.findOneAndUpdate(
    { _id: currentArc._id, status: 'active' },
    { $set: { status: 'completed', summary } },
    { returnDocument: 'after' },
  );
  if (!completedArc) throw new Error('Arc already completed');

  let newArc;
  try {
    newArc = await Arc.create({
      playthroughId,
      arcIndex: currentArc.arcIndex + 1,
      title: `Arc ${currentArc.arcIndex + 2}`,
      status: 'active',
    });
  } catch {
    // A concurrent completion already opened the next arc — reuse it.
    newArc = await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 });
    if (!newArc) throw new Error('Failed to create the next arc');
  }

  console.log(`[Story] Arc ${currentArc.arcIndex} summarized and completed. New arc ${newArc.arcIndex} created.`);

  return {
    completedArc: {
      _id: currentArc._id,
      title: currentArc.title,
      arcIndex: currentArc.arcIndex,
      summary,
    },
    newArc: {
      _id: newArc._id,
      title: newArc.title,
      arcIndex: newArc.arcIndex,
    },
  };
}
