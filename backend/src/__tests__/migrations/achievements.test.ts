import { describe, it, expect } from 'vitest';
import { Achievement } from '../../models/Achievement';
import { Migration } from '../../migrations/model';
import { runMigrations } from '../../migrations/runner';
import { ACHIEVEMENT_SEEDS } from '../../seed/achievements';

describe('migration runner', () => {
  it('seeds achievement definitions from the seed constants', async () => {
    await runMigrations();

    const count = await Achievement.countDocuments();
    expect(count).toBe(ACHIEVEMENT_SEEDS.length);
    expect(await Migration.countDocuments()).toBeGreaterThan(0);
  });

  it('is idempotent — re-running does not duplicate rows', async () => {
    await runMigrations();
    const firstCount = await Achievement.countDocuments();

    await runMigrations();
    const secondCount = await Achievement.countDocuments();

    expect(secondCount).toBe(firstCount);
    expect(secondCount).toBe(ACHIEVEMENT_SEEDS.length);
  });
});