import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../../models/User';
import { DEMO_USERS, DEMO_PASSWORD } from './ids';

interface DemoUserSpec {
  _id: mongoose.Types.ObjectId;
  username: string;
  displayName: string;
  bio: string;
  level: number;
  xp: number;
  totalScenesCompleted: number;
  totalChoicesMade: number;
  totalCombatWon: number;
  totalStoryCards: number;
  totalShares: number;
  totalSpecialItems: number;
}

// Counters are aligned with the seeded cards / achievements below.
const SPECS: DemoUserSpec[] = [
  {
    _id: DEMO_USERS.demo,
    username: 'demo',
    displayName: 'Demo Wanderer',
    bio: 'Tài khoản demo để thử Bộ sưu tập thẻ bài, Thành tựu và Bạn bè.',
    level: 7,
    xp: 1450,
    totalScenesCompleted: 12,
    totalChoicesMade: 15,
    totalCombatWon: 3,
    totalStoryCards: 12,
    totalShares: 2,
    totalSpecialItems: 2,
  },
  {
    _id: DEMO_USERS.alice,
    username: 'alice_demo',
    displayName: 'Alice',
    bio: 'Bạn của demo.',
    level: 5,
    xp: 800,
    totalScenesCompleted: 6,
    totalChoicesMade: 8,
    totalCombatWon: 1,
    totalStoryCards: 0,
    totalShares: 0,
    totalSpecialItems: 0,
  },
  {
    _id: DEMO_USERS.bob,
    username: 'bob_demo',
    displayName: 'Bob',
    bio: 'Bạn của demo.',
    level: 4,
    xp: 600,
    totalScenesCompleted: 4,
    totalChoicesMade: 5,
    totalCombatWon: 0,
    totalStoryCards: 0,
    totalShares: 0,
    totalSpecialItems: 0,
  },
  {
    _id: DEMO_USERS.carol,
    username: 'carol_demo',
    displayName: 'Carol',
    bio: 'Bạn của demo.',
    level: 6,
    xp: 1000,
    totalScenesCompleted: 8,
    totalChoicesMade: 10,
    totalCombatWon: 2,
    totalStoryCards: 0,
    totalShares: 0,
    totalSpecialItems: 0,
  },
  {
    _id: DEMO_USERS.dave,
    username: 'dave_demo',
    displayName: 'Dave',
    bio: 'Người đã gửi lời mời kết bạn cho demo.',
    level: 3,
    xp: 300,
    totalScenesCompleted: 2,
    totalChoicesMade: 2,
    totalCombatWon: 0,
    totalStoryCards: 0,
    totalShares: 0,
    totalSpecialItems: 0,
  },
];

export async function seedDemoUsers(): Promise<void> {
  const hashed = await bcrypt.hash(DEMO_PASSWORD, 10);

  const ops = SPECS.map((spec) => ({
    updateOne: {
      filter: { _id: spec._id },
      update: {
        $set: {
          username: spec.username,
          email: `${spec.username}@example.com`,
          password: hashed,
          displayName: spec.displayName,
          bio: spec.bio,
          level: spec.level,
          xp: spec.xp,
          totalScenesCompleted: spec.totalScenesCompleted,
          totalChoicesMade: spec.totalChoicesMade,
          totalCombatWon: spec.totalCombatWon,
          totalPlaythroughsCompleted: 0,
          totalStoryCards: spec.totalStoryCards,
          totalShares: spec.totalShares,
          totalEnemiesSpared: 0,
          totalSecretsFound: 0,
          totalWhispersRead: 0,
          totalEchoesResolved: 0,
          totalSpecialItems: spec.totalSpecialItems,
          loginStreak: 0,
          deletedAt: null,
          // Public profiles so the friends / leaderboard features are testable.
          privacySettings: {
            profileVisibility: 'public',
            storyVisibility: 'public',
            achievementVisibility: 'public',
            allowFriendRequests: true,
            showOnLeaderboard: true,
          },
        } as const,
        $setOnInsert: { createdAt: new Date() },
      },
      upsert: true,
    },
  }));

  await User.bulkWrite(ops);
  console.log(`[seed] users upserted: ${SPECS.length}`);
}