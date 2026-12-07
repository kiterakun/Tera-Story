import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import {
  DEMO_USERS,
  DEMO_WORLD,
  DEMO_PLAYTHROUGH,
  DEMO_ARC,
  DEMO_CHAPTER_IDS,
} from './ids';

/**
 * Minimal world / playthrough / arc / chapters owned by the demo user. These
 * exist so the seeded story cards reference real documents (StoryCard requires
 * playthroughId, worldId and a distinct sceneId per card).
 */
export async function seedDemoWorldGraph(): Promise<void> {
  const now = new Date();

  await World.updateOne(
    { _id: DEMO_WORLD },
    {
      $set: {
        name: 'Thế Giới Demo',
        description: 'Thế giới mẫu dùng để kiểm tra các chức năng hệ thống.',
        genre: 'fantasy',
        mapScale: 'world',
        userId: DEMO_USERS.demo,
        resourceTemplates: [],
        locationResourceTemplates: [],
        organizationTemplates: [],
        deletedAt: null,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  await Playthrough.updateOne(
    { _id: DEMO_PLAYTHROUGH },
    {
      $set: {
        name: 'Hành Trình Demo',
        worldId: DEMO_WORLD,
        userId: DEMO_USERS.demo,
        status: 'active',
        premise: '',
        currentArcIndex: 0,
        deletedAt: null,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  await Arc.updateOne(
    { _id: DEMO_ARC },
    {
      $set: {
        title: 'Chương Mở Đầu',
        summary: 'Arc mẫu cho dữ liệu demo.',
        playthroughId: DEMO_PLAYTHROUGH,
        arcIndex: 0,
        status: 'completed',
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  const chapterOps = DEMO_CHAPTER_IDS.map((_id, i) => ({
    updateOne: {
      filter: { _id },
      update: {
        $set: {
          content: `Nội dung chương mẫu ${i + 1}.`,
          arcId: DEMO_ARC,
          playthroughId: DEMO_PLAYTHROUGH,
          chapterIndex: i,
          status: 'completed',
          toolsStatus: 'completed',
          playerChoice: '',
        } as const,
        $setOnInsert: { createdAt: now },
      },
      upsert: true,
    },
  }));

  await Chapter.bulkWrite(chapterOps);
  console.log(
    `[seed] world graph upserted: 1 world, 1 playthrough, 1 arc, ${DEMO_CHAPTER_IDS.length} chapters`,
  );
}