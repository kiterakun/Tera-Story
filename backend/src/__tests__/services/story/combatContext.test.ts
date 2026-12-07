import { buildCombatContext } from '../../../services/story/combatContext';
import type { IWorldSnapshot } from '../../../types/agent.types';
import type { ICombatEncounterDocument } from '../../../models/CombatEncounter';

function makeSnapshot(overrides: Partial<IWorldSnapshot> = {}): IWorldSnapshot {
  return {
    world: { name: 'TestWorld', genre: 'fantasy', description: 'A test world' },
    mapTree: { nodes: [], currentNodeId: null },
    characters: [
      {
        name: 'Hero',
        role: 'protagonist',
        status: 'active',
        description: 'The brave hero',
        dynamicStats: { HP: 100, Attack: 20 },
        personality: 'brave',
        goals: 'save the world',
      },
      {
        name: 'Goblin',
        role: 'npc',
        status: 'active',
        description: 'A sneaky goblin',
        dynamicStats: { HP: 30 },
      },
    ],
    items: [{ name: 'Iron Sword', rarity: 'common', status: 'active' }],
    specialItems: [{ name: 'Fireball', rarity: 'rare', category: 'spell', status: 'active' }],
    organizations: [],
    relationships: [{ characterA: 'Hero', characterB: 'Goblin', type: 'enemy', intensity: 8 }],
    matureConsequences: [],
    activeCombat: null,
    templates: { resource: [], locationResource: [], specialItemCategories: [] },
    arc: { chapterCount: 2, recentChapters: [], previousArcSummaries: [] },
    playerChoice: '',
    language: 'en',
    ...overrides,
  };
}

function makeEncounter(overrides: Partial<ICombatEncounterDocument> = {}): ICombatEncounterDocument {
  return {
    combatants: [
      { characterId: 'p1' as never, name: 'Hero', side: 'player', currentHp: 100, maxHp: 100, defeated: false },
      { characterId: 'e1' as never, name: 'Goblin', side: 'enemy', currentHp: 30, maxHp: 30, defeated: false },
    ],
    rounds: [],
    context: 'A dark forest',
    ...overrides,
  } as ICombatEncounterDocument;
}

describe('buildCombatContext', () => {
  it('includes the world, protagonist, items, special items and combat state', () => {
    const out = buildCombatContext(makeSnapshot(), makeEncounter(), 'slash');
    expect(out).toContain('TestWorld');
    expect(out).toContain('PROTAGONIST');
    expect(out).toContain('The brave hero');
    expect(out).toContain('Iron Sword');
    expect(out).toContain('Fireball');
    expect(out).toContain('COMBAT STATE');
    expect(out).toContain('Player Action: "slash"');
  });

  it('drops HP-like stats from profiles (live HP lives in COMBAT STATE)', () => {
    const out = buildCombatContext(makeSnapshot(), makeEncounter(), 'slash');
    // Sheet HP (HP=100) must not appear in the profile stats…
    expect(out).not.toContain('HP=100');
    // …but the authoritative live HP is present in the combat state.
    expect(out).toContain('Hero: HP 100/100');
    // Non-HP stats are still shown.
    expect(out).toContain('Attack=20');
  });

  it('includes combatant profiles and relationships', () => {
    const out = buildCombatContext(makeSnapshot(), makeEncounter(), 'defend');
    expect(out).toContain('COMBATANTS (full profiles)');
    expect(out).toContain('A sneaky goblin');
    expect(out).toContain('RELATIONSHIPS');
    expect(out).toContain('Hero ↔ Goblin');
  });

  it('includes the current chapter prose and marks that combat starts at its end', () => {
    const out = buildCombatContext(
      makeSnapshot(),
      makeEncounter(),
      'attack',
      'The hero drew the sword as the goblin lunged from the shadows.',
    );
    expect(out).toContain('CURRENT CHAPTER');
    expect(out).toContain('combat begins at the END of this chapter');
    expect(out).toContain('goblin lunged from the shadows');
  });

  it('keeps only the tail of a very long current chapter', () => {
    const longChapter = `${'x'.repeat(7000)}THE-FIGHT-STARTS-HERE`;
    const out = buildCombatContext(makeSnapshot(), makeEncounter(), 'attack', longChapter);
    expect(out).toContain('THE-FIGHT-STARTS-HERE');
    // Truncation marker present, and the repeated-x prefix is capped at 6000.
    expect(out).toContain('…x');
    const xCount = (out.match(/x/g) ?? []).length;
    expect(xCount).toBeLessThanOrEqual(6000);
  });

  it('degrades gracefully without a snapshot', () => {
    const out = buildCombatContext(undefined, makeEncounter(), 'flee');
    expect(out).toContain('COMBAT STATE');
    expect(out).toContain('A dark forest');
    expect(out).not.toContain('PROTAGONIST');
  });
});