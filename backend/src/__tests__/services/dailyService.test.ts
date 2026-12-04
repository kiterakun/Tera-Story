import { describe, it, expect } from 'vitest';
import { User } from '../../models/User';
import { DailyLogin } from '../../models/DailyLogin';
import { getDailyStatus } from '../../services/dailyService';

describe('getDailyStatus — monthCheckIns', () => {
  it('returns the UTC dates checked in during the current month', async () => {
    const user = await User.create({
      username: 'monthuser',
      email: 'month@example.com',
      password: 'password123',
    });
    const userId = user._id.toString();

    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d1 = `${y}-${m}-01`;
    const d2 = `${y}-${m}-02`;

    await DailyLogin.create([
      { userId: user._id, date: d1, streak: 1, reward: { xp: 10, bonusClaimed: false } },
      { userId: user._id, date: d2, streak: 2, reward: { xp: 10, bonusClaimed: false } },
    ]);

    const status = await getDailyStatus(userId);

    expect(status.monthCheckIns).toEqual(expect.arrayContaining([d1, d2]));
  });
});