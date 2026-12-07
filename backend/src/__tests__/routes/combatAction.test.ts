import mongoose from 'mongoose';
import { registerAndGetAgent } from '../helpers';
import { User } from '../../models/User';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Chapter } from '../../models/Chapter';
import { CombatEncounter } from '../../models/CombatEncounter';
import { UserSettings } from '../../models/UserSettings';
import { resolveCombatAction } from '../../services/combatService';
import { buildWorldSnapshot } from '../../services/story/worldSnapshot';
import type { IWorldSnapshot } from '../../types/agent.types';

// Mock the AI + snapshot + registry so the test exercises the route wiring
// (cache lookup/build, Chapter.findById, passing snapshot + chapter to the
// service) without calling a real model.
vi.mock('../../services/combatService', () => ({ resolveCombatAction: vi.fn() }));
vi.mock('../../services/story/worldSnapshot', () => ({ buildWorldSnapshot: vi.fn() }));
vi.mock('../../providers/registry', () => ({
  createUserProviderRegistry: () => ({ getWriterModel: () => ({ model: { mocked: 'model' } }) }),
}));

const mockedResolve = vi.mocked(resolveCombatAction);
const mockedBuild = vi.mocked(buildWorldSnapshot);

const minimalSnapshot: IWorldSnapshot = {
  world: { name: 'Arena', genre: 'fantasy', description: 'd' },
  mapTree: { nodes: [], currentNodeId: null },
  characters: [],
  items: [],
  specialItems: [],
  organizations: [],
  relationships: [],
  matureConsequences: [],
  activeCombat: null,
  templates: { resource: [], locationResource: [], specialItemCategories: [] },
  arc: { chapterCount: 1, recentChapters: [], previousArcSummaries: [] },
  playerChoice: '',
  language: 'en',
};

const aiSettings = {
  contextAgent: { provider: 'openai' as const, model: 'gpt-4' },
  writerAgent: { provider: 'openai' as const, model: 'gpt-4' },
  supportAgent: { provider: 'openai' as const, model: 'gpt-4' },
  imageAgent: { provider: 'openai' as const, model: 'gpt-4' },
};

describe('POST /api/combat/:combatId/action — wiring', () => {
  beforeEach(() => {
    mockedResolve.mockReset();
    mockedBuild.mockReset();
  });

  it('builds the snapshot, loads the current chapter, and passes both to the narrator', async () => {
    const agent = await registerAndGetAgent({ username: 'combatact', email: 'combatact@test.com' });
    const user = await User.findOne({ email: 'combatact@test.com' }).orFail();
    const world = await World.create({ mapScale: 'world', name: 'Arena', genre: 'fantasy', userId: user._id });
    const playthrough = await Playthrough.create({ name: 'Run', worldId: world._id, userId: user._id });
    const chapter = await Chapter.create({
      arcId: new mongoose.Types.ObjectId(),
      playthroughId: playthrough._id,
      chapterIndex: 1,
      content: 'The goblin lunged from the dark.',
      status: 'completed',
      toolsStatus: 'completed',
    });
    const combat = await CombatEncounter.create({
      playthroughId: playthrough._id,
      chapterId: chapter._id,
      status: 'active',
      context: 'Goblin ambush',
      combatants: [
        { characterId: new mongoose.Types.ObjectId(), name: 'Hero', side: 'player', currentHp: 10, maxHp: 10, defeated: false },
        { characterId: new mongoose.Types.ObjectId(), name: 'Goblin', side: 'enemy', currentHp: 6, maxHp: 6, defeated: false },
      ],
      availableActions: ['attack'],
    });
    await UserSettings.findOneAndUpdate(
      { userId: user._id },
      { language: 'en', aiSettings },
      { upsert: true, returnDocument: 'after' },
    );

    mockedBuild.mockResolvedValue(minimalSnapshot);
    mockedResolve.mockResolvedValue({
      narrative: 'You strike the goblin.',
      encounter: combat as never,
      stateChanges: [],
    });

    const res = await agent.post(`/api/combat/${combat._id}/action`).send({ action: 'attack' });

    expect(res.status).toBe(200);
    // Snapshot built for this playthrough + language.
    expect(mockedBuild).toHaveBeenCalledWith(
      expect.objectContaining({ playthroughId: String(playthrough._id), language: 'en' }),
    );
    // Resolve called with the right combat, action, snapshot and chapter content.
    expect(mockedResolve).toHaveBeenCalledTimes(1);
    const args = mockedResolve.mock.calls[0]!;
    expect(args[0]).toBe(String(combat._id));
    expect(args[1]).toBe('attack');
    expect(args[5]).toBe(minimalSnapshot);
    expect(args[6]).toBe('The goblin lunged from the dark.');
  });

  it('reuses a cached snapshot on the second action', async () => {
    const agent = await registerAndGetAgent({ username: 'combatcache', email: 'combatcache@test.com' });
    const user = await User.findOne({ email: 'combatcache@test.com' }).orFail();
    const world = await World.create({ mapScale: 'world', name: 'Arena', genre: 'fantasy', userId: user._id });
    const playthrough = await Playthrough.create({ name: 'Run', worldId: world._id, userId: user._id });
    const chapter = await Chapter.create({
      arcId: new mongoose.Types.ObjectId(),
      playthroughId: playthrough._id,
      chapterIndex: 1,
      content: 'The fight begins.',
      status: 'completed',
      toolsStatus: 'completed',
    });
    const combat = await CombatEncounter.create({
      playthroughId: playthrough._id,
      chapterId: chapter._id,
      status: 'active',
      context: 'Ambush',
      combatants: [
        { characterId: new mongoose.Types.ObjectId(), name: 'Hero', side: 'player', currentHp: 10, maxHp: 10, defeated: false },
        { characterId: new mongoose.Types.ObjectId(), name: 'Goblin', side: 'enemy', currentHp: 6, maxHp: 6, defeated: false },
      ],
      availableActions: ['attack'],
    });
    await UserSettings.findOneAndUpdate(
      { userId: user._id },
      { language: 'en', aiSettings },
      { upsert: true, returnDocument: 'after' },
    );

    mockedBuild.mockResolvedValue(minimalSnapshot);
    mockedResolve.mockResolvedValue({ narrative: '…', encounter: combat as never, stateChanges: [] });

    await agent.post(`/api/combat/${combat._id}/action`).send({ action: 'attack' });
    await agent.post(`/api/combat/${combat._id}/action`).send({ action: 'defend' });

    // Snapshot built only once; second action reads from cache.
    expect(mockedBuild).toHaveBeenCalledTimes(1);
    expect(mockedResolve).toHaveBeenCalledTimes(2);
  });
});