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

export interface ChapterPreparation {
  playthrough: IPlaythroughDocument;
  settings: IUserSettingsDocument;
  registry: UserProviderRegistry;
  arc: IArcDocument;
  chapter: IChapterDocument;
  chapterCount: number;
}

export async function prepareChapterGeneration(
  playthroughId: string,
  playerChoice: string,
  userId: string
): Promise<ChapterPreparation> {
  // 1. Load playthrough — verify ownership & active status
  const playthrough = await Playthrough.findById(playthroughId);
  if (!playthrough) throw new Error('Playthrough not found');
  if (playthrough.userId.toString() !== userId) throw new Error('Unauthorized');
  if (playthrough.status !== 'active') throw new Error('Playthrough is not active');

  // 1b. Protagonist must exist before generating any chapter
  const protagonist = await Character.findOne({ playthroughId, role: 'protagonist' }).lean();
  if (!protagonist) throw new Error('Protagonist must be created before starting the story');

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
  // current arc BEFORE this chapter is placed in a fresh one. (The choice
  // type only exists on the previous chapter's choices; the incoming
  // playerChoice is its text.)
  const latestChapter = await Chapter.findOne({ playthroughId })
    .sort({ chapterIndex: -1 })
    .select('choices content')
    .lean();
  const chosenChoice = latestChapter?.choices?.find((c) => c.text === playerChoice);
  if (latestChapter && chosenChoice?.type === 'new_arc') {
    const activeArc = await Arc.findOne({ playthroughId, status: 'active' }).sort({ arcIndex: -1 });
    if (activeArc) {
      await Arc.findOneAndUpdate(
        { _id: activeArc._id, status: 'active' },
        {
          $set: {
            status: 'completed',
            summary: latestChapter.content
              ? latestChapter.content.slice(-800)
              : 'The player chose to begin a new arc.',
          },
        },
      );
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

  return { playthrough, settings, registry, arc, chapter, chapterCount };
}
