import mongoose from 'mongoose';
import { StoryCard } from '../../models/StoryCard';
import type { StoryCardRarity, StoryCardCategory } from '../../models/StoryCard';
import {
  DEMO_USERS,
  DEMO_WORLD,
  DEMO_PLAYTHROUGH,
  DEMO_CARD_IDS,
  DEMO_CHAPTER_IDS,
} from './ids';

interface CardSpec {
  title: string;
  description: string;
  rarity: StoryCardRarity;
  category: StoryCardCategory;
}

// 12 cards spanning every rarity and category so the gallery's rarity filter,
// category filter, and rarity sort are all exercisable.
const SPECS: CardSpec[] = [
  { title: 'Bước Chân Đầu Tiên', description: 'Cảnh mở đầu tại làng Hạ Vân.', rarity: 'common', category: 'story' },
  { title: 'Lựa Chọn Ngã Ba', description: 'Khoảnh khắc đưa ra lựa chọn đầu tiên.', rarity: 'common', category: 'milestone' },
  { title: 'Giao Ước Đồng Hành', description: 'Gặp gỡ người bạn đồng hành.', rarity: 'common', category: 'character' },
  { title: 'Kho Báu Lãng Quên', description: 'Phát hiện một cổ vật thất lạc.', rarity: 'common', category: 'discovery' },
  { title: 'Trận Chiến Rừng Xanh', description: 'Đánh bại băng cướp trong rừng.', rarity: 'uncommon', category: 'combat' },
  { title: 'Người Thầy Ẩn Danh', description: 'Được một cao nhân chỉ dạy.', rarity: 'uncommon', category: 'character' },
  { title: 'Bí Mật Giếng Cổ', description: 'Khám phá bí mật dưới giếng làng.', rarity: 'uncommon', category: 'discovery' },
  { title: 'Ngã Rẽ Định Mệnh', description: 'Một chương truyện bước ngoặt.', rarity: 'uncommon', category: 'story' },
  { title: 'Hộ Vệ Thành Trì', description: 'Chiến thắng trước đạo quân xâm lược.', rarity: 'rare', category: 'combat' },
  { title: 'Di Sản Cổ Đại', description: 'Thu thập một di sản quyền năng.', rarity: 'rare', category: 'discovery' },
  { title: 'Danh Vọng Bất Hủ', description: 'Hoàn thành một cột mốc lớn.', rarity: 'rare', category: 'milestone' },
  { title: 'Long Quyết Huyền Thoại', description: 'Chạm tới sức mạnh của rồng thiêng.', rarity: 'epic', category: 'story' },
];

export async function seedDemoCards(): Promise<void> {
  const now = Date.now();

  const ops = SPECS.map((spec, i) => {
    const _id = DEMO_CARD_IDS[i]!;
    const sceneId = DEMO_CHAPTER_IDS[i]!;
    const unlockedAt = new Date(now - i * 6 * 60 * 60 * 1000); // stagger ~6h apart
    const shared = i < 2;
    const shareCount = shared ? (i === 0 ? 3 : 1) : 0;
    const publicShareUrl = shared
      ? `demo-card-${(0x2000 + i + 1).toString(16)}`
      : undefined;

    return {
      updateOne: {
        filter: { _id },
        update: {
          $set: {
            userId: DEMO_USERS.demo,
            playthroughId: DEMO_PLAYTHROUGH,
            worldId: DEMO_WORLD,
            sceneId,
            imageUrl: '',
            title: spec.title,
            description: spec.description,
            rarity: spec.rarity,
            category: spec.category,
            unlockedAt,
            shared,
            shareCount,
            publicShareUrl,
          },
          $setOnInsert: { createdAt: unlockedAt },
        },
        upsert: true,
      },
    };
  });

  await StoryCard.bulkWrite(ops);
  console.log(`[seed] story cards upserted: ${SPECS.length}`);
}