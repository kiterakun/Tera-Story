import { World } from '../../models/World';
import { SpecialItemTemplate } from '../../models/SpecialItemTemplate';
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
        resourceTemplates: [
          { key: 'Sinh lực', type: 'pool', min: 0, max: 1000, defaultValue: 100, displayFormat: '{v} HP' },
          { key: 'Sức mạnh', type: 'number', min: 0, max: 100, defaultValue: 10, displayFormat: '{v}' },
          { key: 'Chức danh', type: 'text', defaultValue: 'Lữ khách' },
        ],
        locationResourceTemplates: [],
        organizationTemplates: [
          {
            type: 'guild',
            description: 'Thương hội và bang hội nghề nghiệp',
            defaultStats: [
              { key: 'Ảnh hưởng', type: 'number', min: 0, max: 100, defaultValue: 10, displayFormat: '{v}' },
              { key: 'Tài sản', type: 'number', min: 0, max: 100, defaultValue: 10, displayFormat: '{v}' },
            ],
          },
          {
            type: 'kingdom',
            description: 'Vương quốc và triều đình',
            defaultStats: [
              { key: 'Quân lực', type: 'number', min: 0, max: 100, defaultValue: 10, displayFormat: '{v}' },
              { key: 'Uy tín', type: 'number', min: 0, max: 100, defaultValue: 10, displayFormat: '{v}' },
            ],
          },
          {
            type: 'cult',
            description: 'Giáo phái và hội kín',
            defaultStats: [
              { key: 'Tín đồ', type: 'number', min: 0, max: 100, defaultValue: 5, displayFormat: '{v}' },
              { key: 'Bí mật', type: 'number', min: 0, max: 100, defaultValue: 5, displayFormat: '{v}' },
            ],
          },
        ],
        deletedAt: null,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  // The demo world must satisfy the mandatory-template rule for all three
  // kinds — without a special-item category every createSpecialItem call
  // would reject ("none defined") and world editing would stay blocked.
  await SpecialItemTemplate.updateOne(
    { worldId: DEMO_WORLD, category: 'Kỹ pháp' },
    {
      $set: {
        worldId: DEMO_WORLD,
        category: 'Kỹ pháp',
        description: 'Chiêu thức và kỹ năng đặc biệt',
        fields: [
          { name: 'Sát thương', type: 'number', required: true },
          { name: 'Cấp', type: 'enum', options: ['Cấp 1', 'Cấp 2', 'Cấp 3'], required: true },
        ],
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