/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { makeInitiateCombatTool } from '../../tools/initiateCombat';
import { CombatEncounter } from '../../models/CombatEncounter';
import { Character } from '../../models/Character';

/**
 * Idempotency regression tests.
 *
 * The writer agent's Pass 2 can be re-run on resume (statefulOrchestrator).
 * Tools that create state (initiateCombat) must be idempotent: calling them
 * twice for the same playthrough/chapter must not create duplicates.
 */

describe('initiateCombat idempotency', () => {
  let playthroughId: string;
  let chapterId: string;

  beforeEach(async () => {
    playthroughId = new mongoose.Types.ObjectId().toString();
    chapterId = new mongoose.Types.ObjectId().toString();

    // Protagonist + enemy must exist for the tool to build combatants
    await Character.create({
      playthroughId,
      worldId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      name: 'Hero',
      description: 'The protagonist',
      role: 'protagonist',
      status: 'active',
      dynamicStats: [{ k: 'HP', v: 100, t: 'pool', maxV: 100 }],
    });
    await Character.create({
      playthroughId,
      worldId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      name: 'Goblin',
      description: 'An enemy',
      role: 'npc',
      status: 'active',
      dynamicStats: [],
    });
  });

  it('second call for same chapter returns the existing active combat', async () => {
    const tool = makeInitiateCombatTool(playthroughId, chapterId);

    const first = await tool.execute!({
      context: 'A goblin attacks',
      protagonistHp: { currentHp: 100, maxHp: 100 },
      enemies: [{ characterName: 'Goblin', currentHp: 30, maxHp: 30 }],
      availableActions: ['Attack', 'Defend', 'Flee'],
    }, {} as any) as any;

    const second = await tool.execute!({
      context: 'A goblin attacks (retry)',
      protagonistHp: { currentHp: 100, maxHp: 100 },
      enemies: [{ characterName: 'Goblin', currentHp: 30, maxHp: 30 }],
      availableActions: ['Attack', 'Defend', 'Flee'],
    }, {} as any) as any;

    expect(first.combatId).toBe(second.combatId);
    const count = await CombatEncounter.countDocuments({ playthroughId, chapterId, status: 'active' });
    expect(count).toBe(1);
  });
});