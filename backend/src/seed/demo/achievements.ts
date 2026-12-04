import { UserAchievement } from '../../models/UserAchievement';
import { ACHIEVEMENT_SEEDS } from '../achievements';
import { DEMO_USERS } from './ids';

interface UnlockSpec {
  progress: number;
  /** Hours ago it was unlocked; omit for not-unlocked rows. */
  unlockedHoursAgo?: number;
}

// A mix of unlocked, in-progress, and untouched achievements for the demo user.
const OVERRIDES: Record<string, UnlockSpec> = {
  first_steps: { progress: 1, unlockedHoursAgo: 240 },
  first_choice: { progress: 1, unlockedHoursAgo: 200 },
  first_blood: { progress: 1, unlockedHoursAgo: 150 },
  first_card: { progress: 1, unlockedHoursAgo: 120 },
  card_enthusiast: { progress: 10, unlockedHoursAgo: 48 },
  first_share: { progress: 1, unlockedHoursAgo: 96 },
  sharer: { progress: 2 }, // in progress (threshold 10)
  world_wanderer: { progress: 12, unlockedHoursAgo: 72 },
  explorer_spirit: { progress: 12, unlockedHoursAgo: 60 },
  warrior: { progress: 3 }, // in progress (threshold 10)
  halfway_there: { progress: 7, unlockedHoursAgo: 30 },
};

export async function seedDemoAchievements(): Promise<void> {
  const now = Date.now();

  const ops = ACHIEVEMENT_SEEDS.map((seed) => {
    const override = OVERRIDES[seed.key];
    const progress = override?.progress ?? 0;
    const unlockedAt =
      override?.unlockedHoursAgo !== undefined
        ? new Date(now - override.unlockedHoursAgo * 60 * 60 * 1000)
        : null;

    return {
      updateOne: {
        filter: { userId: DEMO_USERS.demo, achievementKey: seed.key },
        update: {
          $set: { progress, unlockedAt },
          $setOnInsert: { createdAt: unlockedAt ?? now },
        },
        upsert: true,
      },
    };
  });

  await UserAchievement.bulkWrite(ops);
  console.log(`[seed] user achievements upserted: ${ops.length}`);
}