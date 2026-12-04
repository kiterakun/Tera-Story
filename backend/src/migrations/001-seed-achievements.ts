import { Achievement } from '../models/Achievement';
import { ACHIEVEMENT_SEEDS } from '../seed/achievements';

/**
 * 001 — Seed achievement definitions.
 *
 * The runtime only ever wrote `UserAchievement` progress rows keyed by
 * `achievementKey`; the `Achievement` collection itself (the definitions read
 * by GET /api/achievements) was never populated outside tests. This migration
 * upserts every seed definition, so the achievements page renders correctly.
 *
 * Idempotent: upserts by the unique `key`, refreshing definition fields while
 * leaving existing rows (and any user progress referencing them) intact.
 */
async function up(): Promise<void> {
  const ops = ACHIEVEMENT_SEEDS.map((seed) => ({
    updateOne: {
      filter: { key: seed.key },
      update: { $set: seed },
      upsert: true,
    },
  }));

  if (ops.length === 0) return;

  const result = await Achievement.bulkWrite(ops);
  console.log(
    `[migrate] achievements upserted: ${result.upsertedCount} inserted, ${result.modifiedCount} updated`,
  );
}

export default { name: '001-seed-achievements', up };