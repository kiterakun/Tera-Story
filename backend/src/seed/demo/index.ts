import { User } from '../../models/User';
import { Friendship } from '../../models/Friendship';
import { StoryCard } from '../../models/StoryCard';
import { UserAchievement } from '../../models/UserAchievement';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import {
  DEMO_USERS,
  DEMO_WORLD,
  DEMO_PLAYTHROUGH,
  DEMO_ARC,
  DEMO_CARD_IDS,
  DEMO_CHAPTER_IDS,
} from './ids';
import { seedDemoUsers } from './users';
import { seedDemoWorldGraph } from './world';
import { seedDemoCards } from './cards';
import { seedDemoAchievements } from './achievements';
import { seedDemoSocial } from './social';

/** Remove only demo-owned data (matched by the fixed demo ids). */
export async function cleanDemoData(): Promise<void> {
  const demoUserIds = Object.values(DEMO_USERS);

  await Promise.all([
    User.deleteMany({ _id: { $in: demoUserIds } }),
    Friendship.deleteMany({
      $or: [{ userId: { $in: demoUserIds } }, { friendId: { $in: demoUserIds } }],
    }),
    StoryCard.deleteMany({ _id: { $in: DEMO_CARD_IDS } }),
    UserAchievement.deleteMany({ userId: DEMO_USERS.demo }),
    Chapter.deleteMany({ _id: { $in: DEMO_CHAPTER_IDS } }),
    Arc.deleteMany({ _id: DEMO_ARC }),
    Playthrough.deleteMany({ _id: DEMO_PLAYTHROUGH }),
    World.deleteMany({ _id: DEMO_WORLD }),
  ]);

  console.log('[seed] demo data cleaned');
}

/** Seed the full demo dataset. Idempotent — safe to run repeatedly. */
export async function runDemoSeed(options?: { clean?: boolean }): Promise<void> {
  if (options?.clean) {
    await cleanDemoData();
  }

  await seedDemoUsers();
  await seedDemoWorldGraph();
  await seedDemoCards();
  await seedDemoAchievements();
  await seedDemoSocial();

  console.log('[seed] demo seed complete');
}

// Re-export ids for scripts/tests that need the demo credentials.
export { DEMO_USERS, DEMO_PASSWORD } from './ids';