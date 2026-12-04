import { describe, it, expect } from 'vitest';
import { User } from '../../models/User';
import { StoryCard } from '../../models/StoryCard';
import { Friendship } from '../../models/Friendship';
import { UserAchievement } from '../../models/UserAchievement';
import { runDemoSeed, cleanDemoData, DEMO_PASSWORD } from '../../seed/demo';
import { DEMO_CARD_IDS } from '../../seed/demo/ids';

describe('demo seed', () => {
  it('seeds users, cards, friendships and achievements', async () => {
    await runDemoSeed();

    expect(await User.countDocuments()).toBe(5);
    expect(await StoryCard.countDocuments()).toBe(DEMO_CARD_IDS.length);
    expect(await Friendship.countDocuments()).toBe(5);
    expect(await UserAchievement.countDocuments()).toBeGreaterThan(0);
  });

  it('is idempotent — re-running keeps counts stable', async () => {
    await runDemoSeed();
    await runDemoSeed();

    expect(await User.countDocuments()).toBe(5);
    expect(await StoryCard.countDocuments()).toBe(DEMO_CARD_IDS.length);
    expect(await Friendship.countDocuments()).toBe(5);
  });

  it('demo account authenticates with the seeded password', async () => {
    await runDemoSeed();

    const demo = await User.findOne({ username: 'demo' });
    expect(demo).not.toBeNull();
    expect(await demo!.comparePassword(DEMO_PASSWORD)).toBe(true);
  });

  it('cleanDemoData removes every demo document', async () => {
    await runDemoSeed();
    await cleanDemoData();

    expect(await User.countDocuments()).toBe(0);
    expect(await StoryCard.countDocuments()).toBe(0);
    expect(await Friendship.countDocuments()).toBe(0);
    expect(await UserAchievement.countDocuments()).toBe(0);
  });
});