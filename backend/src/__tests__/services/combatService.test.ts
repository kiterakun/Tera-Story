import mongoose from 'mongoose';
import { vi } from 'vitest';

vi.mock('ai', () => ({ streamText: vi.fn() }));
import { streamText } from 'ai';
const mockStreamText = vi.mocked(streamText);

import { CombatEncounter } from '../../models/CombatEncounter';
import { Character } from '../../models/Character';
import { User } from '../../models/User';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Chapter } from '../../models/Chapter';
import { Arc } from '../../models/Arc';

// We test the error-branch logic only (validation, early returns) because
// the full AI resolution requires mocking streamText + extractJson + db models
// which is essentially an integration test.

describe('resolveCombatAction — validation & early returns', () => {
  let userId: string;
  let playthroughId: string;
  let chapterId: string;
  let finishedCombatId: string;
  const nonExistentId = new mongoose.Types.ObjectId().toString();

  beforeAll(async () => {
    // Sync indexes so unique constraints are enforced in test MongoDB
    await User.syncIndexes();
    await Arc.syncIndexes();
    await Chapter.syncIndexes();
  });

  beforeEach(async () => {
    const user = await User.create({
      username: 'combatuser',
      email: 'combat@test.com',
      password: 'password123',
    });
    userId = String(user._id);

    const world = await World.create({ mapScale: 'world',
      name: 'BattleWorld',
      genre: 'fantasy',
      userId: user._id,
    });

    const playthrough = await Playthrough.create({
      name: 'BattleRun',
      worldId: world._id,
      userId: user._id,
    });
    playthroughId = String(playthrough._id);

    const arc = await Arc.create({
      title: 'Arc1',
      playthroughId: playthrough._id,
      arcIndex: 0,
    });

    const chapter = await Chapter.create({
      content: 'pre-battle',
      arcId: arc._id,
      playthroughId: playthrough._id,
      chapterIndex: 0,
      status: 'completed',
      toolsStatus: 'completed',
    });
    chapterId = String(chapter._id);

    // Create an active combat encounter
    await CombatEncounter.create({
      playthroughId: playthrough._id,
      chapterId: chapter._id,
      context: 'A dark forest',
      status: 'active',
      combatants: [
        {
          characterId: new mongoose.Types.ObjectId(),
          name: 'Hero',
          side: 'player',
          currentHp: 100,
          maxHp: 100,
          defeated: false,
        },
        {
          characterId: new mongoose.Types.ObjectId(),
          name: 'Goblin',
          side: 'enemy',
          currentHp: 30,
          maxHp: 30,
          defeated: false,
        },
      ],
      availableActions: ['Attack', 'Defend'],
    });

    // Create a finished combat
    const finishedCombat = await CombatEncounter.create({
      playthroughId: playthrough._id,
      chapterId: chapter._id,
      context: 'A quiet glade',
      status: 'victory',
      combatants: [],
    });
    finishedCombatId = String(finishedCombat._id);
  });

  // The resolveCombatAction function does not export a pure-function version,
  // so we import it dynamically to avoid module-level side-effects.
  // We test the validation logic by invoking it with controlled inputs,
  // relying on the fact that the function will throw early before calling AI.
  let resolveCombatAction: typeof import('../../services/combatService').resolveCombatAction;

  beforeAll(async () => {
    const mod = await import('../../services/combatService');
    resolveCombatAction = mod.resolveCombatAction;
  });

  it('throws when combat not found', async () => {
    await expect(
      resolveCombatAction(
        nonExistentId,
        'slash',
        userId,
        {} as Parameters<typeof import('../../services/combatService').resolveCombatAction>[3], // model not needed for early throws
        'en',
      ),
    ).rejects.toThrow('Combat encounter not found');
  });

  it('throws when combat is not active', async () => {
    await expect(
      resolveCombatAction(
        finishedCombatId,
        'slash',
        userId,
        {} as Parameters<typeof import('../../services/combatService').resolveCombatAction>[3],
        'en',
      ),
    ).rejects.toThrow('Combat is not active');
  });

  it('throws when all combatants are defeated', async () => {
    // Create an active combat where both sides have defeated combatants
    const allDead = await CombatEncounter.create({
      playthroughId: new mongoose.Types.ObjectId(playthroughId),
      chapterId: new mongoose.Types.ObjectId(chapterId),
      context: 'graveyard',
      status: 'active',
      combatants: [
        {
          characterId: new mongoose.Types.ObjectId(),
          name: 'DeadHero',
          side: 'player',
          currentHp: 0,
          maxHp: 100,
          defeated: true,
        },
        {
          characterId: new mongoose.Types.ObjectId(),
          name: 'DeadEnemy',
          side: 'enemy',
          currentHp: 0,
          maxHp: 30,
          defeated: true,
        },
      ],
    });

    await expect(
      resolveCombatAction(
        String(allDead._id),
        'attack',
        userId,
        {} as Parameters<typeof import('../../services/combatService').resolveCombatAction>[3],
        'en',
      ),
    ).rejects.toThrow('Combat has already ended');
  });

  function mockCombatLlm(payload: Record<string, unknown>) {
    mockStreamText.mockReturnValue({
      text: Promise.resolve(JSON.stringify(payload)),
    } as never);
  }

  type ModelArg = Parameters<typeof import('../../services/combatService').resolveCombatAction>[3];

  it('ignores a premature LLM victory claim while enemies still stand (HP wins)', async () => {
    mockCombatLlm({
      narrative: 'The goblin staggers but stands.',
      damages: [{ target: 'Goblin', amount: 5, type: 'damage' }],
      newAvailableActions: ['Attack again'],
      combatEnded: true,
      endReason: 'victory',
    });

    const active = await CombatEncounter.findOne({ playthroughId, status: 'active' }).orFail();
    const result = await resolveCombatAction(String(active._id), 'slash', userId, {} as ModelArg, 'en');

    expect(result.encounter.status).toBe('active');
    const goblin = result.encounter.combatants.find((c) => c.name === 'Goblin')!;
    expect(goblin.currentHp).toBe(25);
    expect(goblin.defeated).toBeFalsy();
  });

  it('syncs final HP to a number-type health stat at combat end (cap from template)', async () => {
    // Dedicated world where health is a plain number stat (cap = template max).
    const numWorld = await World.create({
      mapScale: 'world',
      name: 'NumberHealthWorld',
      genre: 'fantasy',
      userId: new mongoose.Types.ObjectId(userId),
      resourceTemplates: [
        { key: 'Máu', type: 'number', min: 0, max: 200, defaultValue: 150 },
      ],
      organizationTemplates: [
        { type: 'guild', description: 'Test', defaultStats: [{ key: 'Ảnh hưởng', type: 'number', min: 0, max: 100, defaultValue: 10 }] },
      ],
    } as never);
    const pt = await Playthrough.create({ name: 'NumberHealthRun', worldId: numWorld._id, userId });
    const ptId = String(pt._id);
    const ch = await Chapter.create({
      content: 'pre-battle',
      arcId: new mongoose.Types.ObjectId(),
      playthroughId: pt._id,
      chapterIndex: 0,
      status: 'completed',
      toolsStatus: 'completed',
    });

    const hero = await Character.create({
      playthroughId: pt._id, worldId: numWorld._id, userId, name: 'HeroN', description: 'P', role: 'protagonist', status: 'active',
      dynamicStats: [{ k: 'Máu', v: 120, t: 'number' }],
    });
    const goblin = await Character.create({
      playthroughId: pt._id, worldId: numWorld._id, userId, name: 'GoblinN', description: 'E', role: 'npc', status: 'active',
      dynamicStats: [{ k: 'Máu', v: 60, t: 'number' }],
    });

    const encounter = await CombatEncounter.create({
      playthroughId: pt._id,
      chapterId: ch._id,
      context: 'Number health arena',
      status: 'active',
      combatants: [
        { characterId: hero._id, name: 'HeroN', side: 'player', currentHp: 120, maxHp: 200, defeated: false },
        { characterId: goblin._id, name: 'GoblinN', side: 'enemy', currentHp: 60, maxHp: 200, defeated: false },
      ],
      availableActions: ['Attack', 'Flee'],
    });

    mockCombatLlm({
      narrative: 'The goblin falls. HeroN is grazed.',
      damages: [
        { target: 'GoblinN', amount: 999, type: 'damage' },
        { target: 'HeroN', amount: 35, type: 'damage' },
      ],
      newAvailableActions: ['Press on'],
      combatEnded: false,
      endReason: null,
    });

    const result = await resolveCombatAction(String(encounter._id), 'finishing blow', userId, {} as ModelArg, 'en');
    expect(result.encounter.status).toBe('victory');
    expect(ptId).toBeDefined();

    const heroAfter = await Character.findById(hero._id).lean();
    const goblinAfter = await Character.findById(goblin._id).lean();
    // Number health sync: current HP written, no pool fields invented.
    expect(heroAfter?.dynamicStats.find((s) => s.k === 'Máu')).toMatchObject({ v: 85, t: 'number' });
    expect(goblinAfter?.dynamicStats.find((s) => s.k === 'Máu')).toMatchObject({ v: 0 });
    expect(goblinAfter?.status).toBe('dead');
  });

  it('ends combat by HP even when the LLM forgets to say so', async () => {
    mockCombatLlm({
      narrative: 'The goblin falls.',
      damages: [{ target: 'Goblin', amount: 999, type: 'damage' }],
      newAvailableActions: ['Attack again'],
      combatEnded: false,
      endReason: null,
    });

    const active = await CombatEncounter.findOne({ playthroughId, status: 'active' }).orFail();
    const result = await resolveCombatAction(String(active._id), 'finishing blow', userId, {} as ModelArg, 'en');

    expect(result.encounter.status).toBe('victory');
    const goblin = result.encounter.combatants.find((c) => c.name === 'Goblin')!;
    expect(goblin.currentHp).toBe(0);
    expect(goblin.defeated).toBe(true);
  });
});
