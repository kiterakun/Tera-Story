import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Character } from '../../models/Character';
import { Item } from '../../models/Item';
import { SpecialItem } from '../../models/SpecialItem';
import { Organization } from '../../models/Organization';
import { Location } from '../../models/Location';
import { MapNode } from '../../models/MapNode';
import { ConsequenceSeed } from '../../models/ConsequenceSeed';
import { CombatEncounter } from '../../models/CombatEncounter';
import { UserSettings } from '../../models/UserSettings';
import { World } from '../../models/World';
import { addLocation, revealLocation } from '../../agents/mapAgent';
import { createUserProviderRegistry } from '../../providers/registry';
import { resolveContextWindow } from '../modelCheckService';
import { runContextAgent } from '../../agents/contextAgent';
import { buildWorldSnapshot } from './worldSnapshot';
import { reachableWithin, type MovementGraph, type MovementNode } from './movementGraph';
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

async function ensureMapExists(
  playthrough: { worldId: import('mongoose').Types.ObjectId },
  registry: ReturnType<typeof createUserProviderRegistry>
): Promise<void> {
  const world = await World.findById(playthrough.worldId).lean();
  // Multiverse worlds build their map via the customiser / spawn, not auto-generation.
  if (world?.mapScale) return;

  const continentCount = await import('../../models/Continent').then((m) =>
    m.Continent.countDocuments({ worldId: playthrough.worldId })
  );
  if (continentCount === 0) {
    if (world) {
      const { generateWorldMap } = await import('../../agents/mapAgent');
      await generateWorldMap({
        worldId: playthrough.worldId.toString(),
        worldDescription: world.description,
        genre: world.genre,
        model: registry.getSupportModel(),
      });
    }
  }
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
): Promise<import('../../types/agent.types').IContextOutput> {
  if (state.contextOutput) {
    return state.contextOutput;
  }

  const result = await withAgentRetry(
    async () => {
      const output = await runContextAgent({
        playthroughId: state.playthroughId.toString(),
        currentArcId: state.arcId.toString(),
        playerChoice: state.playerChoice,
        userId: state.userId.toString(),
        model: registry.getContextModel(),
        language: settings.language,
        snapshot,
      });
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
  await stateService.cacheContextOutput(state._id.toString(), result);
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
      const output = await runWriterAgent({
        contextOutput,
        snapshot,
        playthroughId: state.playthroughId.toString(),
        arcId: state.arcId.toString(),
        chapterId: chapter._id.toString(),
        worldId: playthroughWorldId,
        userId: state.userId.toString(),
        model: registry.getWriterModel(),
        language: settings.language,
        onToken: callbacks.onToken,
      });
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
  // Idempotency: clean entities created in this chapter and clear old choices.
  // Covers ALL tool-created entity types so retries/resumes don't accumulate duplicates.
  // Location is NOT included here (no createdInChapterId field) — the discoverLocation
  // tool has its own findOne idempotency check, so a time-window delete would risk
  // wiping legitimate locations created by concurrent chapters or the user.
  const chapterId = chapter._id.toString();
  await Promise.all([
    Character.deleteMany({ playthroughId: state.playthroughId, createdInChapterId: chapterId }),
    Item.deleteMany({ playthroughId: state.playthroughId, createdInChapterId: chapterId }),
    SpecialItem.deleteMany({ playthroughId: state.playthroughId, createdInChapterId: chapterId }),
    Organization.deleteMany({ playthroughId: state.playthroughId, createdInChapterId: chapterId }),
    // ConsequenceSeed: delete seeds triggered by this chapter (re-created on retry)
    ConsequenceSeed.deleteMany({ playthroughId: state.playthroughId, triggerChapterId: chapterId }),
    // CombatEncounter: delete encounters for this chapter (re-created on retry)
    CombatEncounter.deleteMany({ playthroughId: state.playthroughId, chapterId }),
  ]);
  await Chapter.findByIdAndUpdate(chapter._id, {
    choices: [],
    toolsStatus: 'running',
  });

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
      await runWriterAgent({
        contextOutput,
        snapshot,
        playthroughId: state.playthroughId.toString(),
        arcId: state.arcId.toString(),
        chapterId,
        worldId: playthroughWorldId,
        userId: state.userId.toString(),
        model: registry.getWriterModel(),
        language: settings.language,
        skipPass1: true,
        onToolsStart: callbacks.onToolsStart,
        onToolsComplete: callbacks.onToolsComplete,
        onToolCall: handleToolCall,
      });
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

      // ── Multiverse model (MapNode) ──
      if (world?.mapScale) {
        // 1) Arrive at a pending destination (travel declared in the previous chapter).
        if (playthrough.travelStatus?.toNodeId) {
          const { fromNodeId, toNodeId } = playthrough.travelStatus;
          await Playthrough.findByIdAndUpdate(state.playthroughId, {
            $set: { currentNodeId: toNodeId, travelStatus: null, lastActiveAt: new Date() },
          });
          if (fromNodeId) await MapNode.findByIdAndUpdate(fromNodeId, { $set: { status: 'visited' } });
          await MapNode.findByIdAndUpdate(toNodeId, { $set: { status: 'visited' } });
          emit(state.playthroughId.toString(), 'location:travel', {
            from: fromNodeId?.toString() ?? null,
            to: toNodeId.toString(),
            arrived: true,
          });
        }

        // 2) Depart toward the chosen destination (travel happens during the NEXT chapter).
        const freshChapter = await Chapter.findById(chapter._id).lean();
        const selectedChoice = freshChapter?.choices?.find(
          (c: { text: string; travelTo?: string }) => c.text === state.playerChoice
        );
        const travelTo = (selectedChoice as { travelTo?: string } | undefined)?.travelTo;
        if (!travelTo) return;

        const dest = await MapNode.findById(travelTo).lean();
        if (!dest || dest.worldId.toString() !== playthrough.worldId.toString()) return;

        const fromId = playthrough.currentNodeId?.toString() ?? dest._id.toString();
        const protagonist = await Character.findOne({
          playthroughId: state.playthroughId,
          role: 'protagonist',
        }).lean();
        const baseMove: IMovement = protagonist?.movement ?? DEFAULT_MOVEMENT;
        const modeOverride = (selectedChoice as { travelMode?: IMovement['mode'] } | undefined)?.travelMode;
        const move: IMovement = modeOverride ? { ...baseMove, mode: modeOverride } : baseMove;

        // Validate reachability (skip the move if out of range — the story must respect movement).
        const nodes = await MapNode.find({ worldId: playthrough.worldId }).lean();
        const graph: MovementGraph = new Map();
        for (const n of nodes) {
          graph.set(n._id.toString(), {
            id: n._id.toString(),
            name: n.name,
            tierType: n.tierType,
            level: n.level,
            pos: n.pos as { x: number; y: number },
            area: n.area,
            areaUnit: n.areaUnit,
            connectedNodeIds: (n.connectedNodeIds ?? []).map((id) => id.toString()),
          } satisfies MovementNode);
        }
        const reach = reachableWithin(fromId, move, graph);
        if (!reach.has(dest._id.toString())) {
          console.warn(
            `[Travel] destination ${dest.name} (${dest.tierType}) out of movement range for mode=${move.mode} range=${move.range}${move.unit}; travel skipped.`
          );
          return;
        }

        await Playthrough.findByIdAndUpdate(state.playthroughId, {
          $set: {
            travelStatus: {
              fromNodeId: fromId,
              toNodeId: dest._id,
              mode: move.mode,
            },
            lastActiveAt: new Date(),
          },
        });
        if (fromId !== dest._id.toString()) {
          await MapNode.findByIdAndUpdate(fromId, { $set: { status: 'traveling' } });
        }
        emit(state.playthroughId.toString(), 'location:travel', {
          from: fromId,
          to: dest._id.toString(),
          mode: move.mode,
          departed: true,
        });
        return;
      }

      // ── Legacy 4-level model (old worlds) ──
      // Re-fetch chapter to get fresh choices — the tools phase (generateChoices)
      // writes choices to the DB after the chapter was originally loaded.
      const freshChapter = await Chapter.findById(chapter._id).lean();
      const selectedChoice = freshChapter?.choices?.find((c: { text: string; travelTo?: string }) => c.text === state.playerChoice);
      const travelTo = selectedChoice?.travelTo;
      if (!travelTo) return;

      const oldLocationId = playthrough.currentLocationId?.toString() ?? null;
      let locationDoc = await Location.findById(travelTo).lean();

      if (!locationDoc) {
        // travelTo is a regionId → create (or reuse) a gateway location there.
        const existing = await Location.findOne({
          regionId: travelTo,
          playthroughId: state.playthroughId,
          archivedAt: null,
        }).lean();
        if (existing) {
          locationDoc = existing;
        } else {
          const createdLocation = await addLocation({
            regionId: travelTo,
            playthroughId: state.playthroughId.toString(),
            name: 'New Destination',
            description: 'Discovered during travel',
            type: 'wilderness',
            ...(oldLocationId ? { connectedTo: oldLocationId } : {}),
            autoConnect: !oldLocationId,
          });
          locationDoc = createdLocation.toObject();
        }
      } else if (oldLocationId && locationDoc._id.toString() !== oldLocationId) {
        // Symmetric link between the old and new location.
        await Location.findByIdAndUpdate(oldLocationId, {
          $addToSet: { connectedLocations: locationDoc._id },
        });
        await Location.findByIdAndUpdate(locationDoc._id, {
          $addToSet: { connectedLocations: oldLocationId },
        });
      }

      if (!locationDoc) {
        throw new Error('Failed to resolve location for travel: ' + travelTo);
      }

      // Reveal the destination if it was undiscovered (exists, player now knows it).
      if (locationDoc.status === 'undiscovered') {
        await revealLocation(locationDoc._id.toString());
        locationDoc = (await Location.findById(locationDoc._id).lean()) ?? locationDoc;
      }

      const newLocationId = locationDoc._id.toString();
      await Playthrough.findByIdAndUpdate(state.playthroughId, {
        $set: { currentLocationId: newLocationId, lastActiveAt: new Date() },
      });

      emit(state.playthroughId.toString(), 'location:travel', {
        from: oldLocationId,
        to: newLocationId,
        location: locationDoc,
      });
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

  // Build the deterministic snapshot once for this chapter (shared by context +
  // both writer passes). Ensure the map exists first (synchronously).
  await ensureMapExists(playthrough, registry);
  const snapshot = await buildWorldSnapshot({
    playthroughId: state.playthroughId.toString(),
    playerChoice: state.playerChoice,
    language,
  });

  // Update running state snapshot for manual retries
  if (reloadSettings) {
    await stateService.incrementUserRetryCount(state._id.toString());
    await ChapterGenerationState.findByIdAndUpdate(state._id, {
      $set: { modelSnapshot: settings.aiSettings },
    });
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

  while (phase) {
    if (stateService.isPhaseCompleted(state, phase) && phase !== 'complete') {
      if (phase === 'context' && state.contextOutput) contextOutput = state.contextOutput;
      phase = getNextPhase(phase) ?? 'complete';
      continue;
    }

    if (phase === 'context') {
      contextOutput = await runContextPhase(state, chapter, registry, { language }, snapshot);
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
  userId: string
): Promise<{ chapter: IChapterDocument; content: string }> {
  const prep = await prepareChapterGeneration(playthroughId, playerChoice, userId);
  // ensureMapExists is now called inside runContextPhase (covers both stream + non-stream)

  const state = await stateService.createGenerationState({
    playthroughId,
    chapterId: prep.chapter._id.toString(),
    arcId: prep.arc._id.toString(),
    userId,
    playerChoice,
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
  onToolsComplete?: () => void
): Promise<{ chapter: IChapterDocument; content: string }> {
  const prep = await prepareChapterGeneration(playthroughId, playerChoice, userId);

  const state = await stateService.createGenerationState({
    playthroughId,
    chapterId: prep.chapter._id.toString(),
    arcId: prep.arc._id.toString(),
    userId,
    playerChoice,
    modelSnapshot: prep.settings.aiSettings,
  });

  const callbacks: GenerationCallbacks = { onToken, onToolsStart, onToolsComplete };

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

export async function resumeChapter(
  playthroughId: string,
  userId: string,
  onToken?: (token: string) => void,
  onToolsStart?: () => void,
  onToolsComplete?: () => void
): Promise<{ chapter: IChapterDocument; content: string }> {
  const playthrough = await Playthrough.findById(playthroughId);
  if (!playthrough) throw new Error('Playthrough not found');
  if (playthrough.userId.toString() !== userId) throw new Error('Unauthorized');

  const state = await stateService.getLatestGenerationState(playthroughId);
  if (!state) throw new Error('No generation state found to resume');
  if (state.status === 'running') throw new Error('Generation is already in progress');
  if (state.status === 'completed') throw new Error('Generation already completed');

  const callbacks: GenerationCallbacks = { onToken, onToolsStart, onToolsComplete };

  await log(playthroughId, userId, 'chapter_retried', 'info', 'User resumed chapter generation', {
    chapterId: state.chapterId.toString(),
    language: 'en',
    details: { failedPhase: state.error?.failedPhase, userRetryCount: state.userRetryCount + 1 },
  });

  // Reset current phase to pending for retry
  await stateService.resetPhaseForRetry(state._id.toString(), state.currentPhase);

  try {
    return await runGenerationFromState(state, callbacks, true);
  } catch (err) {
    // Reload state from DB before marking error, in case a sub-phase failed
    const freshState = await stateService.getLatestGenerationState(playthroughId);
    if (freshState) await handleGenerationError(freshState);
    throw err;
  }
}

async function handleGenerationError(
  state: IChapterGenerationStateDocument
): Promise<void> {
  const chapter = await Chapter.findById(state.chapterId).lean();
  if (!chapter) return;

  if (!chapter.content) {
    await Chapter.findByIdAndUpdate(chapter._id, { status: 'failed' });
  } else if (chapter.toolsStatus !== 'completed') {
    await Chapter.findByIdAndUpdate(chapter._id, { toolsStatus: 'failed' });
  }
}

// Convenience function for route-level retry compatibility
export async function retryChapter(
  chapterId: string,
  userId: string
): Promise<{ chapter: IChapterDocument; content: string }> {
  const chapter = await Chapter.findById(chapterId);
  if (!chapter) throw new Error('Chapter not found');
  return resumeChapter(chapter.playthroughId.toString(), userId);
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

  const chapters = await Chapter.find({ arcId: currentArc._id })
    .sort({ chapterIndex: 1 })
    .select('content chapterIndex')
    .lean();

  if (chapters.length === 0) throw new Error('No chapters in current arc to summarize');

  const settings = await loadUserSettings(userId);
  const registry = createUserProviderRegistry(settings.aiSettings);

  const { streamText } = await import('ai');
  const chapterTexts = chapters
    .map((ch: { content?: string; chapterIndex: number }) => `[Chapter ${ch.chapterIndex + 1}]\n${ch.content ?? ''}`)
    .join('\n---\n');

  const summaryPrompt = `Summarize the following story arc into a concise narrative summary (2-4 paragraphs). Capture the key events, character developments, important decisions, and plot points. This summary will be used as context for future chapters, so include all critically important information.\n\nLanguage: ${settings.language}\n\n${chapterTexts}`;

  const result = streamText({
    model: registry.getContextModel(),
    system: 'You are a story analyst. Create concise but comprehensive arc summaries that preserve all important plot information. Respond with the summary text only, no JSON or formatting.',
    prompt: summaryPrompt,
    temperature: 0.3,
  });

  const summary = await result.text;

  currentArc.status = 'completed';
  currentArc.summary = summary;
  await currentArc.save();

  const newArc = await Arc.create({
    playthroughId,
    arcIndex: currentArc.arcIndex + 1,
    title: `Arc ${currentArc.arcIndex + 2}`,
    status: 'active',
  });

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
