import { Achievement } from '../models/Achievement';
import type { IAchievementDocument } from '../models/Achievement';
import { UserAchievement } from '../models/UserAchievement';
import { User } from '../models/User';
import { StoryCard } from '../models/StoryCard';
import mongoose from 'mongoose';
import { ACHIEVEMENT_SEEDS } from '../seed/achievements';
import { emit, emitToUser } from './sseManager';

interface AchievementEvent {
  type: 'scene_completed' | 'choice_made' | 'combat_won' | 'card_unlocked' | 'playthrough_completed' | 'enemy_spared' | 'secret_discovered';
  data?: Record<string, unknown>;
}

interface CheckAchievementsResult {
  unlocked: IAchievementDocument[];
  progressUpdated: string[];
}

function getFieldValue(user: unknown, field: string): number {
  if (user && typeof user === 'object' && field in user) {
    const val = (user as Record<string, unknown>)[field];
    return typeof val === 'number' ? val : 0;
  }
  return 0;
}

export async function initializeUserAchievements(userId: string): Promise<void> {
  // Insert only MISSING seeds so achievements added to the catalogue later
  // also reach existing users (previously any existing row short-circuited
  // the whole init and new achievements were never granted).
  const existingKeys = new Set(
    (await UserAchievement.find({ userId }).select('achievementKey').lean()).map((d) => d.achievementKey),
  );
  const missing = ACHIEVEMENT_SEEDS.filter((seed) => !existingKeys.has(seed.key));
  if (missing.length === 0) return;

  try {
    await UserAchievement.insertMany(
      missing.map((seed) => ({ userId, achievementKey: seed.key, progress: 0, unlockedAt: null })),
      { ordered: false },
    );
  } catch {
    // Concurrent init race — the unique index guards duplicates; the next
    // checkAchievements call will see the winning insert's rows.
  }
}

export async function checkAchievements(
  userId: string,
  event: AchievementEvent
): Promise<CheckAchievementsResult> {
  await initializeUserAchievements(userId);

  const user = await User.findById(userId).lean();
  if (!user) throw new Error('User not found');

  const userAchievements = await UserAchievement.find({
    userId,
    unlockedAt: null,
  }).lean();

  if (userAchievements.length === 0) {
    return { unlocked: [], progressUpdated: [] };
  }

  const keys = userAchievements.map((ua) => ua.achievementKey);
  const achievements = await Achievement.find({ key: { $in: keys } }).lean();

  const unlocked: IAchievementDocument[] = [];
  const progressUpdated: string[] = [];

  for (const ach of achievements) {
    const ua = userAchievements.find((u) => u.achievementKey === ach.key);
    if (!ua) continue;

    const criteria = ach.unlockCriteria;

    // Level-based check
    if (criteria.field === 'level') {
      const userLevel = getFieldValue(user, 'level');
      if (userLevel >= (criteria.threshold ?? 1)) {
        await unlockAchievement(userId, ach, userLevel);
        unlocked.push(ach as unknown as IAchievementDocument);
        const achievementPayload = {
          achievementKey: ach.key,
          achievementName: ach.name,
          xpReward: ach.xpReward,
        };
        emitToUser(userId, 'achievement_unlock', achievementPayload);
        // Mirror on the playthrough channel so the reader (which subscribes to
        // that stream, not the user stream) shows the unlock toast in real time.
        const playthroughId = event.data?.playthroughId;
        if (typeof playthroughId === 'string') {
          emit(playthroughId, 'achievement_unlock', achievementPayload);
        }
        continue;
      }
    }

    // Count-based check
    if (criteria.type === 'count' && criteria.field) {
      const currentVal = getFieldValue(user, criteria.field);
      const threshold = criteria.threshold ?? 1;

      // Update progress
      if (currentVal !== ua.progress) {
        await UserAchievement.updateOne(
          { userId, achievementKey: ach.key },
          { $set: { progress: currentVal } }
        );
        progressUpdated.push(ach.key);
      }

      if (currentVal >= threshold) {
        await unlockAchievement(userId, ach, currentVal);
        unlocked.push(ach as unknown as IAchievementDocument);
        const achievementPayload = {
          achievementKey: ach.key,
          achievementName: ach.name,
          xpReward: ach.xpReward,
        };
        emitToUser(userId, 'achievement_unlock', achievementPayload);
        // Mirror on the playthrough channel so the reader (which subscribes to
        // that stream, not the user stream) shows the unlock toast in real time.
        const playthroughId = event.data?.playthroughId;
        if (typeof playthroughId === 'string') {
          emit(playthroughId, 'achievement_unlock', achievementPayload);
        }
      }
      continue;
    }

    // Streak-based check
    if (criteria.type === 'streak' && criteria.field) {
      const currentVal = getFieldValue(user, criteria.field);
      const threshold = criteria.threshold ?? 1;

      if (currentVal !== ua.progress) {
        await UserAchievement.updateOne(
          { userId, achievementKey: ach.key },
          { $set: { progress: currentVal } }
        );
        progressUpdated.push(ach.key);
      }

      if (currentVal >= threshold) {
        await unlockAchievement(userId, ach, currentVal);
        unlocked.push(ach as unknown as IAchievementDocument);
        const achievementPayload = {
          achievementKey: ach.key,
          achievementName: ach.name,
          xpReward: ach.xpReward,
        };
        emitToUser(userId, 'achievement_unlock', achievementPayload);
        // Mirror on the playthrough channel so the reader (which subscribes to
        // that stream, not the user stream) shows the unlock toast in real time.
        const playthroughId = event.data?.playthroughId;
        if (typeof playthroughId === 'string') {
          emit(playthroughId, 'achievement_unlock', achievementPayload);
        }
      }
      continue;
    }

    // Playthrough complete check
    if (criteria.type === 'playthrough_complete') {
      const count = getFieldValue(user, 'totalPlaythroughsCompleted');
      const threshold = criteria.threshold ?? 1;

      if (count !== ua.progress) {
        await UserAchievement.updateOne(
          { userId, achievementKey: ach.key },
          { $set: { progress: count } }
        );
        progressUpdated.push(ach.key);
      }

      if (count >= threshold) {
        await unlockAchievement(userId, ach, count);
        unlocked.push(ach as unknown as IAchievementDocument);
        const achievementPayload = {
          achievementKey: ach.key,
          achievementName: ach.name,
          xpReward: ach.xpReward,
        };
        emitToUser(userId, 'achievement_unlock', achievementPayload);
        // Mirror on the playthrough channel so the reader (which subscribes to
        // that stream, not the user stream) shows the unlock toast in real time.
        const playthroughId = event.data?.playthroughId;
        if (typeof playthroughId === 'string') {
          emit(playthroughId, 'achievement_unlock', achievementPayload);
        }
      }
      continue;
    }

    // Collection threshold check (e.g. 5 StoryCards of every rarity)
    if (criteria.type === 'collection_threshold' && criteria.condition === 'all_rarities_5') {
      const counts = await StoryCard.aggregate<{ _id: string; n: number }>([
        { $match: { userId: new mongoose.Types.ObjectId(userId) } },
        { $group: { _id: '$rarity', n: { $sum: 1 } } },
      ]);
      const byRarity = new Map(counts.map((c) => [c._id, c.n]));
      const rarities = ['common', 'uncommon', 'rare', 'epic'];
      const minCount = Math.min(...rarities.map((r) => byRarity.get(r) ?? 0));
      if (minCount !== ua.progress) {
        await UserAchievement.updateOne(
          { userId, achievementKey: ach.key },
          { $set: { progress: minCount } },
        );
        progressUpdated.push(ach.key);
      }
      if (rarities.every((r) => (byRarity.get(r) ?? 0) >= 5)) {
        await unlockAchievement(userId, ach, minCount);
        unlocked.push(ach as unknown as IAchievementDocument);
        const achievementPayload = {
          achievementKey: ach.key,
          achievementName: ach.name,
          xpReward: ach.xpReward,
        };
        emitToUser(userId, 'achievement_unlock', achievementPayload);
        const playthroughId = event.data?.playthroughId;
        if (typeof playthroughId === 'string') {
          emit(playthroughId, 'achievement_unlock', achievementPayload);
        }
      }
      continue;
    }

    // Specific action check
    if (criteria.type === 'specific_action') {
      if (criteria.condition) {
        // Check if the event matches the condition
        const eventData = event.data ?? {};
        const eventCondition = eventData.condition as string | undefined;
        if (eventCondition === criteria.condition) {
          await unlockAchievement(userId, ach, ua.progress);
          unlocked.push(ach as unknown as IAchievementDocument);
          const achievementPayload = {
            achievementKey: ach.key,
            achievementName: ach.name,
            xpReward: ach.xpReward,
          };
          emitToUser(userId, 'achievement_unlock', achievementPayload);
          // Mirror on the playthrough channel (see other branches) so the
          // reader's real-time unlock toast fires for specific_action unlocks.
          const playthroughId = event.data?.playthroughId;
          if (typeof playthroughId === 'string') {
            emit(playthroughId, 'achievement_unlock', achievementPayload);
          }
        }
      }
    }
  }

  // Advance the daily unlock_achievement quest by the number unlocked this run
  // (dynamic import avoids a potential cycle with dailyService).
  if (unlocked.length > 0) {
    try {
      const { updateQuestProgress } = await import('./dailyService');
      await updateQuestProgress(userId, 'unlock_achievement', unlocked.length);
    } catch (qErr) {
      console.error('Failed to update unlock_achievement quest progress:', qErr);
    }
  }

  return { unlocked, progressUpdated };
}

async function unlockAchievement(
  userId: string,
  achievement: { key: string; xpReward: number },
  currentProgress: number,
): Promise<void> {
  // Atomic claim: only the first caller whose update matches the
  // `unlockedAt: null` guard actually flips it (modifiedCount === 1). This
  // closes the TOCTOU window where two concurrent checkAchievements calls
  // could both pass the candidate query and both award XP.
  //
  // Persist `currentProgress` (the value that satisfied the criteria) — NOT a
  // stale in-memory `ua.progress`. The count/streak branches bump progress with
  // a separate updateOne just above, so reusing the pre-read `ua.progress` here
  // would clobber the freshly-written value back to its old (often 0) number,
  // leaving an unlocked achievement showing "0%".
  const result = await UserAchievement.updateOne(
    { userId, achievementKey: achievement.key, unlockedAt: null },
    {
      $set: {
        unlockedAt: new Date(),
        progress: currentProgress,
      },
    }
  );

  if (result.modifiedCount !== 1) return; // already unlocked by a concurrent call

  // Award XP — import dynamically to avoid circular dependency concern
  const { addXp } = await import('./progressionService');
  await addXp(userId, achievement.xpReward, 'achievement_unlock', {
    achievementKey: achievement.key,
  });
}

export async function getAchievements(
  userId: string,
  filters?: { category?: string; status?: string; rarity?: string }
) {
  await initializeUserAchievements(userId);

  const query: Record<string, unknown> = {};
  if (filters?.category) query.category = filters.category;
  if (filters?.rarity) query.rarity = filters.rarity;

  const achievements = await Achievement.find(query).sort({ sortOrder: 1 }).lean();
  const userAchievements = await UserAchievement.find({ userId }).lean();

  const result = achievements.map((ach) => {
    const ua = userAchievements.find((u) => u.achievementKey === ach.key);
    return {
      ...ach,
      unlocked: !!ua?.unlockedAt,
      unlockedAt: ua?.unlockedAt ?? null,
      progress: ua?.progress ?? 0,
    };
  });

  const totalUnlocked = result.filter((r) => r.unlocked).length;

  // Filter by status if provided
  let filtered = result;
  if (filters?.status === 'unlocked') {
    filtered = result.filter((r) => r.unlocked);
  } else if (filters?.status === 'locked') {
    filtered = result.filter((r) => !r.unlocked);
  } else if (filters?.status === 'in_progress') {
    filtered = result.filter((r) => !r.unlocked && r.progress > 0);
  }

  return {
    achievements: filtered,
    stats: {
      total: achievements.length,
      unlocked: totalUnlocked,
      percentComplete: Math.round((totalUnlocked / achievements.length) * 100),
    },
  };
}

export async function getRecentAchievements(userId: string, limit = 5) {
  const recent = await UserAchievement.find({
    userId,
    unlockedAt: { $ne: null },
  })
    .sort({ unlockedAt: -1 })
    .limit(limit)
    .lean();

  if (recent.length === 0) return [];

  const keys = recent.map((r) => r.achievementKey);
  const achievements = await Achievement.find({ key: { $in: keys } }).lean();

  return recent.map((ua) => {
    const ach = achievements.find((a) => a.key === ua.achievementKey);
    return { ...ua, achievement: ach ?? null };
  });
}
