import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Character } from '../../models/Character';
import { UserSettings } from '../../models/UserSettings';
import { createUserProviderRegistry } from '../../providers/registry';
import type { UserProviderRegistry } from '../../providers/registry';
import type { IChapterDocument } from '../../models/Chapter';
import type { IPlaythroughDocument } from '../../models/Playthrough';
import type { IArcDocument } from '../../models/Arc';
import type { IUserSettingsDocument } from '../../models/UserSettings';
import { ChapterGenerationState } from '../../models/ChapterGenerationState';
import { isGenerationStale } from '../chapterGenerationStateService';
import { buildArcExcerpt } from './arcSummary';
import { summarizeArcWithLLM } from './arcLLMSummary';

export interface StructuredChoice {
  type?: 'continue' | 'new_arc' | 'custom';
  travelTo?: string;
  travelMode?: string;
}

export interface ChapterPreparation {
  playthrough: IPlaythroughDocument;
  settings: IUserSettingsDocument;
  registry: UserProviderRegistry;
  arc: IArcDocument;
  chapter: IChapterDocument;
  chapterCount: number;
  /** The picked choice resolved structurally (or by text match for legacy clients). */
  chosenChoice?: { text: string; type: 'continue' | 'new_arc' | 'custom'; travelTo?: string; travelMode?: string };
}

export async function prepareChapterGeneration(
  playthroughId: string,
  playerChoice: string,
  userId: string,
  structuredChoice?: StructuredChoice
): Promise<ChapterPreparation> {
  // 1. Load playthrough — verify ownership & active status
  const playthrough = await Playthrough.findById(playthroughId);
  if (!playthrough) throw new Error('Playthrough not found');
  if (playthrough.userId.toString() !== userId) throw new Error('Unauthorized');
  if (playthrough.status !== 'active') throw new Error('Playthrough is not active');

  // 1b. Protagonist must exist before generating any chapter
  const protagonist = await Character.findOne({ playthroughId, role: 'protagonist' }).lean();
  if (!protagonist) throw new Error('Protagonist must be created before starting the story');

  // 1c. No concurrent generation: a fresh running state or an awaiting_user
  // state must be resumed/finished first. Starting a new chapter on top of
  // them interleaves content saves, tools cleanup and travel transitions,
  // and poisons latest-chapter choice resolution with placeholders.
  const latestGenState = await ChapterGenerationState.findOne({ playthroughId })
    .sort({ createdAt: -1 })
    .lean();
  if (latestGenState) {
    if (latestGenState.status === 'awaiting_user') {
      throw new Error('A previous chapter generation needs attention — resume it before starting a new chapter.');
    }
    if (latestGenState.status === 'running' && !isGenerationStale(latestGenState)) {
      throw new Error('A chapter generation is already in progress for this playthrough.');
    }
  }

  // 2. Load user AI settings → build provider registry (auto-create defaults if missing)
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
  const registry = createUserProviderRegistry(settings.aiSettings);

  // 2b. A "new_arc" choice made at the end of the previous chapter closes the
  // current arc BEFORE this chapter is placed in a fresh one. Resolve the
  // picked choice from the latest COMPLETED chapter (failed placeholders at
  // the tail must not hide it); a structurally-passed choice wins over the
  // exact-text match.
  const latestChapter = await Chapter.findOne({ playthroughId, status: 'completed' })
    .sort({ chapterIndex: -1 })
    .select('choices content arcId')
    .lean();
  const matchedChoice = latestChapter?.choices?.find((c) => c.text === playerChoice);
  const chosenChoice = structuredChoice?.type
    ? {
        text: playerChoice,
        type: structuredChoice.type,
        ...(structuredChoice.travelTo ? { travelTo: structuredChoice.travelTo } : {}),
        ...(structuredChoice.travelMode ? { travelMode: structuredChoice.travelMode } : {}),
      }
    : matchedChoice
      ? {
          text: matchedChoice.text,
          type: matchedChoice.type,
          ...(matchedChoice.travelTo ? { travelTo: matchedChoice.travelTo } : {}),
          ...(matchedChoice.travelMode ? { travelMode: matchedChoice.travelMode } : {}),
        }
      : undefined;
  if (chosenChoice?.type === 'new_arc') {
    const activeArc = await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 });
    // Only close an arc that actually has chapters. An empty active arc means
    // summarizeArc already closed the story arc this chapter and opened this
    // fresh one — closing it again would strand the new chapter in yet
    // another arc with a meaningless summary.
    if (activeArc) {
      const arcChapters = await Chapter.find({ arcId: activeArc._id, status: 'completed' })
        .sort({ chapterIndex: 1 })
        .select('content chapterIndex choices')
        .lean();
      if (arcChapters.length > 0) {
        // LLM summary (same quality bar as the manual summarize action); on
        // any provider failure fall back to the bounded excerpt so chapter
        // generation is never blocked by the summarizer.
        let summary: string;
        try {
          const handle = registry.getContextModel();
          summary = await summarizeArcWithLLM({
            model: handle.model,
            providerOptions: handle.providerOptions,
            language: settings.language,
            chapters: arcChapters,
            closingChoiceText: chosenChoice.text,
          });
        } catch (err) {
          console.warn('[Story] LLM arc summary failed for new_arc close — falling back to excerpt:', err);
          summary = buildArcExcerpt(arcChapters, 20_000, 6000);
        }
        await Arc.findOneAndUpdate(
          { _id: activeArc._id, status: 'active' },
          {
            $set: {
              status: 'completed',
              summary,
            },
          },
        );
      }
    }
  }

  // 3. Determine current arc: find most recent active, or create the next one
  // (arcIndex derived from the highest existing index — never hardcoded 0,
  // which would collide with the unique index once any arc exists).
  let arc = await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 });
  if (!arc) {
    const latestArc = await Arc.findOne({ playthroughId }).sort({ arcIndex: -1 }).select('arcIndex').lean();
    const nextIndex = (latestArc?.arcIndex ?? -1) + 1;
    arc = await Arc.create({
      playthroughId,
      arcIndex: nextIndex,
      title: `Arc ${nextIndex + 1}`,
      status: 'active',
    });
  }

  // 4. Determine chapter index: count existing chapters across ALL arcs (global index)
  const chapterCount = await Chapter.countDocuments({ playthroughId });

  // 5. Create placeholder chapter with 'generating' status
  const chapter = await Chapter.create({
    content: '',
    arcId: arc._id,
    playthroughId,
    chapterIndex: chapterCount,
    status: 'generating',
    playerChoice,
    metadata: { generatedAt: new Date() },
  });
  console.log(`[Story] Placeholder chapter created: id=${chapter._id}, arcId=${arc._id}, index=${chapterCount}`);

  return { playthrough, settings, registry, arc, chapter, chapterCount, chosenChoice };
}
