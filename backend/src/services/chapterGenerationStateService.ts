import { ChapterGenerationState, GenerationPhase, IChapterGenerationStateDocument } from '../models/ChapterGenerationState';
import type { IContextOutput } from '../types/agent.types';
import type { IAISettings } from '../types/user.types';

const PHASE_ORDER: GenerationPhase[] = [
  'context',
  'writing',
  'tools',
  'post_effects',
  'travel',
  'complete',
];

export interface CreateGenerationStateParams {
  playthroughId: string;
  chapterId: string;
  arcId: string;
  userId: string;
  playerChoice: string;
  /** Structured form of the picked choice (preferred over text re-matching). */
  chosenChoiceType?: 'continue' | 'new_arc' | 'custom';
  chosenTravelTo?: string;
  chosenTravelMode?: string;
  modelSnapshot: IAISettings;
}

export async function createGenerationState(
  params: CreateGenerationStateParams
): Promise<IChapterGenerationStateDocument> {
  return ChapterGenerationState.create({
    playthroughId: params.playthroughId,
    chapterId: params.chapterId,
    arcId: params.arcId,
    userId: params.userId,
    playerChoice: params.playerChoice,
    ...(params.chosenChoiceType ? { chosenChoiceType: params.chosenChoiceType } : {}),
    ...(params.chosenTravelTo ? { chosenTravelTo: params.chosenTravelTo } : {}),
    ...(params.chosenTravelMode ? { chosenTravelMode: params.chosenTravelMode } : {}),
    status: 'running',
    currentPhase: 'context',
    phases: PHASE_ORDER.map((phase) => ({
      phase,
      status: 'pending',
      attempts: 0,
      maxAttempts: phase === 'complete' ? 1 : 4,
    })),
    autoRetryCount: 0,
    userRetryCount: 0,
    modelSnapshot: params.modelSnapshot,
  });
}

export async function getLatestGenerationState(
  playthroughId: string
): Promise<IChapterGenerationStateDocument | null> {
  // Latest = most recently CREATED state. Sorting by updatedAt lets late
  // bookkeeping writes on an old state resurrect it as "latest".
  return ChapterGenerationState.findOne({ playthroughId })
    .sort({ createdAt: -1, updatedAt: -1 })
    .lean();
}

export async function getGenerationStateByChapter(
  chapterId: string
): Promise<IChapterGenerationStateDocument | null> {
  return ChapterGenerationState.findOne({ chapterId }).lean();
}

function getPhase(
  state: IChapterGenerationStateDocument,
  phase: GenerationPhase
) {
  const p = state.phases.find((p) => p.phase === phase);
  if (!p) throw new Error(`Phase ${phase} not found in generation state`);
  return p;
}

export async function startPhase(
  stateId: string,
  phase: GenerationPhase
): Promise<IChapterGenerationStateDocument> {
  return ChapterGenerationState.findByIdAndUpdate(
    stateId,
    {
      $set: {
        currentPhase: phase,
        status: 'running',
        [`phases.$[phase].status`]: 'running',
        [`phases.$[phase].lastStartedAt`]: new Date(),
      },
      $inc: { [`phases.$[phase].attempts`]: 1 },
      $unset: { error: '', completedAt: '' },
    },
    {
      arrayFilters: [{ 'phase.phase': phase }],
      returnDocument: 'after',
    }
  ) as Promise<IChapterGenerationStateDocument>;
}

export async function completePhase(
  stateId: string,
  phase: GenerationPhase,
  outputs?: Record<string, unknown>
): Promise<IChapterGenerationStateDocument> {
  const update: Record<string, unknown> = {
    [`phases.$[phase].status`]: 'completed',
    [`phases.$[phase].lastCompletedAt`]: new Date(),
    [`phases.$[phase].lastError`]: null,
  };
  if (outputs) {
    update[`phases.$[phase].outputs`] = outputs;
  }

  return ChapterGenerationState.findByIdAndUpdate(
    stateId,
    { $set: update },
    {
      arrayFilters: [{ 'phase.phase': phase }],
      returnDocument: 'after',
    }
  ) as Promise<IChapterGenerationStateDocument>;
}

export async function failPhase(
  stateId: string,
  phase: GenerationPhase,
  error: {
    message: string;
    code?: string;
    stack?: string;
    provider?: string;
    model?: string;
  }
): Promise<IChapterGenerationStateDocument> {
  const state = await ChapterGenerationState.findById(stateId);
  if (!state) throw new Error('Generation state not found');

  const phaseState = getPhase(state, phase);
  phaseState.status = 'failed';
  phaseState.lastError = {
    message: error.message,
    code: error.code,
    stack: error.stack,
    provider: error.provider,
    model: error.model,
    timestamp: new Date(),
  };

  state.autoRetryCount += 1;
  state.status = 'awaiting_user';
  state.error = {
    message: error.message,
    code: error.code,
    failedPhase: phase,
    provider: error.provider,
    model: error.model,
  };

  await state.save();
  return state;
}

export async function markAutoRetry(stateId: string): Promise<void> {
  await ChapterGenerationState.findByIdAndUpdate(stateId, {
    $inc: { autoRetryCount: 1 },
  });
}

export async function incrementUserRetryCount(stateId: string): Promise<IChapterGenerationStateDocument | null> {
  return ChapterGenerationState.findByIdAndUpdate(
    stateId,
    {
      $inc: { userRetryCount: 1 },
      $set: { status: 'running' },
      $unset: { error: '', completedAt: '' },
    },
    { returnDocument: 'after' }
  );
}

export async function completeGenerationState(
  stateId: string
): Promise<IChapterGenerationStateDocument | null> {
  return ChapterGenerationState.findByIdAndUpdate(
    stateId,
    {
      $set: {
        status: 'completed',
        currentPhase: 'complete',
        completedAt: new Date(),
        error: null,
      },
    },
    { returnDocument: 'after' }
  );
}

export async function cacheContextOutput(
  stateId: string,
  contextOutput: IContextOutput
): Promise<void> {
  await ChapterGenerationState.findByIdAndUpdate(stateId, {
    $set: { contextOutput },
  });
}

/** Persist the deterministic snapshot for a chapter generation so resumes
 *  reuse the same world state the cached context output was derived from
 *  (rebuilding on resume could mix post-tool mutations into a pre-tool outline). */
export async function persistSnapshot(
  stateId: string,
  snapshot: import('../types/agent.types').IWorldSnapshot
): Promise<void> {
  await ChapterGenerationState.findByIdAndUpdate(stateId, {
    $set: { snapshot },
  });
}

export function getNextPhase(phase: GenerationPhase): GenerationPhase | null {
  const idx = PHASE_ORDER.indexOf(phase);
  return idx >= 0 && idx < PHASE_ORDER.length - 1 ? PHASE_ORDER[idx + 1]! : null;
}

export function isPhaseCompleted(
  state: IChapterGenerationStateDocument,
  phase: GenerationPhase
): boolean {
  const p = state.phases.find((p) => p.phase === phase);
  return p?.status === 'completed';
}

export function getPhaseAttempts(
  state: IChapterGenerationStateDocument,
  phase: GenerationPhase
): number {
  const p = state.phases.find((p) => p.phase === phase);
  return p?.attempts ?? 0;
}

export async function markEffectApplied(
  stateId: string,
  effectKey: string
): Promise<void> {
  await ChapterGenerationState.findByIdAndUpdate(stateId, {
    $addToSet: { appliedEffects: effectKey },
  });
}

/**
 * Remove an effect marker. Used by the mark-before-do pattern: an effect is
 * marked applied *before* it runs so a crash mid-effect is not re-applied on
 * resume; if the effect then fails, the marker is removed so a retry re-runs it.
 */
export async function unmarkEffectApplied(
  stateId: string,
  effectKey: string
): Promise<void> {
  await ChapterGenerationState.findByIdAndUpdate(stateId, {
    $pull: { appliedEffects: effectKey },
  });
}

export async function getAppliedEffects(
  stateId: string
): Promise<string[]> {
  const state = await ChapterGenerationState.findById(stateId).select('appliedEffects').lean();
  return state?.appliedEffects ?? [];
}

export async function resetPhaseForRetry(
  stateId: string,
  phase: GenerationPhase
): Promise<IChapterGenerationStateDocument | null> {
  return ChapterGenerationState.findByIdAndUpdate(
    stateId,
    {
      $set: {
        [`phases.$[phase].status`]: 'pending',
        [`phases.$[phase].lastError`]: null,
        status: 'running',
        currentPhase: phase,
      },
    },
    {
      arrayFilters: [{ 'phase.phase': phase }],
      returnDocument: 'after',
    }
  );
}

/**
 * A `running` state whose current phase has not started for this long is
 * almost certainly abandoned (process restart/crash mid-phase — completePhase
 * and other bookkeeping never ran). Resume treats it as resumable instead of
 * blocking forever; a genuinely in-flight generation refreshes lastStartedAt
 * only at phase boundaries, so the threshold stays generous.
 */
export const STALE_GENERATION_MS = 20 * 60 * 1000;

export function isGenerationStale(
  state: Pick<IChapterGenerationStateDocument, 'currentPhase' | 'phases' | 'updatedAt'>,
  now: Date = new Date(),
): boolean {
  const phase = state.phases.find((p) => p.phase === state.currentPhase);
  const reference = phase?.lastStartedAt ?? state.updatedAt;
  if (!reference) return true;
  return now.getTime() - new Date(reference).getTime() > STALE_GENERATION_MS;
}

/**
 * Move a generation state out of `running` into `awaiting_user` after an
 * error that escaped the per-phase retry handling, so the user can resume it
 * (resume refuses states still marked `running`). Phase statuses are left
 * untouched — resume re-runs from `currentPhase`.
 */
export async function markGenerationAwaitingUser(
  stateId: string,
  message: string,
): Promise<void> {
  const state = await ChapterGenerationState.findById(stateId).select('currentPhase error').lean();
  if (!state) return;
  await ChapterGenerationState.findByIdAndUpdate(stateId, {
    $set: {
      status: 'awaiting_user',
      // Preserve the original failure detail when failPhase already recorded it.
      error: {
        message: state.error?.message || message,
        failedPhase: state.error?.failedPhase ?? state.currentPhase,
      },
    },
  });
}
