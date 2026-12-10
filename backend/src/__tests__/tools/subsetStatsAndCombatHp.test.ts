/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';

const { queueImageGeneration } = vi.hoisted(() => ({ queueImageGeneration: vi.fn() }));
vi.mock('../../services/imageService', () => ({ queueImageGeneration }));

import { makeCreateCharacterTool } from '../../tools/createCharacter';
import { makeCreateOrganizationTool } from '../../tools/createOrganization';
import { makeCreateSpecialItemTool } from '../../tools/createSpecialItem';
import { makeInitiateCombatTool } from '../../tools/initiateCombat';
import { makeUpdateStatsTool } from '../../tools/updateStats';
import { makeUpdateOrganizationTool } from '../../tools/updateOrganization';
import { buildDynamicStatsFromInput, updateStat } from '../../services/characterService';
import { Character } from '../../models/Character';
import { CombatEncounter } from '../../models/CombatEncounter';
import { Organization } from '../../models/Organization';
import { Playthrough } from '../../models/Playthrough';
import { SpecialItemTemplate } from '../../models/SpecialItemTemplate';
import { World } from '../../models/World';

const WHY = 'Recurring figure who will shape upcoming chapters';

describe('subset NPC stats + combat HP resolution', () => {
  let playthroughId: string;
  let userId: string;
  let worldId: string;
  let chapterId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    userId = new mongoose.Types.ObjectId().toString();
    chapterId = new mongoose.Types.ObjectId().toString();
    const world = await World.create({
      mapScale: 'world',
      name: 'Subset World',
      description: 'Test world',
      genre: 'fantasy',
      userId,
      resourceTemplates: [
        { key: 'Sinh lực', type: 'pool', min: 0, max: 1000, defaultValue: 100 },
        { key: 'Sức mạnh', type: 'number', min: 0, max: 100, defaultValue: 10 },
        { key: 'Chức danh', type: 'text', defaultValue: 'Lữ khách' },
        {
          key: 'Trang bị',
          type: 'object',
          children: [
            { key: 'Vũ khí', type: 'text', defaultValue: '' },
            { key: 'Độ bền', type: 'number', min: 0, max: 100, defaultValue: 50 },
          ],
        },
      ],
      organizationTemplates: [
        {
          type: 'guild',
          description: 'Trade guilds',
          defaultStats: [
            { key: 'Ảnh hưởng', type: 'number', min: 0, max: 100, defaultValue: 10 },
            { key: 'Ngân khố', type: 'pool', min: 0, max: 100000, defaultValue: 1000 },
          ],
        },
      ],
    } as never);
    worldId = world._id.toString();
    const pt = await Playthrough.create({ name: 'Subset Run', worldId: world._id, userId });
    playthroughId = pt._id.toString();
    await SpecialItemTemplate.create({
      worldId: world._id,
      category: 'Technique',
      description: 'Test techniques',
      fields: [
        { name: 'Power', type: 'number', required: true },
        { name: 'Rank', type: 'enum', options: ['A', 'B'], required: true },
      ],
    });
  });

  it('createCharacter persists ONLY the subset the AI sent (no default fill-in)', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, '[[char:Mira]] entered the hall.');
    const result = (await tool.execute!(
      {
        name: 'Mira',
        description: 'A masked stranger',
        role: 'npc',
        significance: 'supporting',
        whyItMatters: WHY,
        dynamicStats: { 'Sinh lực': 30, 'Trang bị.Vũ khí': 'Nỏ nhẹ' },
      },
      {} as never,
    )) as any;
    expect(result.characterId).toBeDefined();

    const saved = await Character.findById(result.characterId).lean();
    const keys = (saved?.dynamicStats ?? []).map((s) => s.k);
    expect(keys).toEqual(['Sinh lực', 'Trang bị']);
    const hp = saved?.dynamicStats.find((s) => s.k === 'Sinh lực');
    expect(hp).toMatchObject({ v: 30, maxV: 30, t: 'pool' });
    const equip = saved?.dynamicStats.find((s) => s.k === 'Trang bị');
    expect(equip?.children).toMatchObject([{ k: 'Vũ khí', v: 'Nỏ nhẹ' }]);
  });

  it('createCharacter pool {value,maxV} sets cap explicitly; bare oversized value clamps to template ceiling', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, '[[char:Boss]] [[char:Weakling]]');
    const boss = (await tool.execute!(
      {
        name: 'Boss', description: 'A warlord', role: 'npc', significance: 'key', whyItMatters: WHY,
        dynamicStats: { 'Sinh lực': { value: 120, maxV: 800 } },
      },
      {} as never,
    )) as any;
    const bossDoc = await Character.findById(boss.characterId).lean();
    expect(bossDoc?.dynamicStats.find((s) => s.k === 'Sinh lực')).toMatchObject({ v: 120, maxV: 800 });

    const weak = (await tool.execute!(
      {
        name: 'Weakling', description: 'A frail elder', role: 'npc', significance: 'supporting', whyItMatters: WHY,
        dynamicStats: { 'Sinh lực': 5000 },
      },
      {} as never,
    )) as any;
    const weakDoc = await Character.findById(weak.characterId).lean();
    expect(weakDoc?.dynamicStats.find((s) => s.k === 'Sinh lực')).toMatchObject({ v: 1000, maxV: 1000 });
    expect(weak.warnings?.join(' ')).toMatch(/clamped/);
  });

  it('protagonist strict build requires every template path, even when values equal defaults', async () => {
    await expect(
      buildDynamicStatsFromInput(worldId, [
        { k: 'Sinh lực', v: 80, t: 'pool', maxV: 80 },
      ] as never),
    ).rejects.toThrow(/Missing required protagonist stats: Sức mạnh, Chức danh, Trang bị, Trang bị\.Vũ khí, Trang bị\.Độ bền/);

    const ok = await buildDynamicStatsFromInput(worldId, [
      { k: 'Sinh lực', v: 80, t: 'pool', maxV: 80 },
      { k: 'Sức mạnh', v: 42, t: 'number' },
      { k: 'Chức danh', v: 'Kiếm sĩ', t: 'text' },
      { k: 'Trang bị', t: 'object', children: [{ k: 'Vũ khí', v: 'Kiếm gỗ', t: 'text' }, { k: 'Độ bền', v: 77, t: 'number' }] },
    ] as never);
    expect(ok.find((s) => s.k === 'Sức mạnh')).toMatchObject({ v: 42 });

    // Regression: the create form seeds every stat at its template value and
    // may submit it unchanged. Presence of every key/child is complete — a
    // value equal to the default (including a pool with only v supplied)
    // must not be misread as "not provided".
    const defaults = await buildDynamicStatsFromInput(worldId, [
      { k: 'Sinh lực', v: 100, t: 'pool' },
      { k: 'Sức mạnh', v: 10, t: 'number' },
      { k: 'Chức danh', v: 'Lữ khách', t: 'text' },
      {
        k: 'Trang bị',
        v: '',
        t: 'object',
        children: [
          { k: 'Vũ khí', v: '', t: 'text' },
          { k: 'Độ bền', v: 50, t: 'number' },
        ],
      },
    ] as never);
    expect(defaults.find((s) => s.k === 'Sinh lực')).toMatchObject({ v: 100, maxV: 100 });
    expect(defaults.find((s) => s.k === 'Chức danh')).toMatchObject({ v: 'Lữ khách' });
  });

  it('updateStats backfills a template stat the subset sheet does not carry yet', async () => {
    const npc = await Character.create({
      playthroughId, worldId, userId, name: 'Linh', description: 'A scout', role: 'npc', status: 'active',
      dynamicStats: [{ k: 'Chức danh', v: 'Thám tử', t: 'text' }],
    });
    const tool = makeUpdateStatsTool(playthroughId, userId);
    const result = (await tool.execute!(
      {
        characterName: 'Linh',
        updates: [
          { key: 'Sức mạnh', value: 55 },
          { key: 'Trang bị.Vũ khí', value: 'Dao găm' },
        ],
      },
      {} as never,
    )) as any;
    expect(result.updated).toBe(true);

    const saved = await Character.findById(npc._id).lean();
    expect(saved?.dynamicStats.find((s) => s.k === 'Sức mạnh')).toMatchObject({ v: 55 });
    const equip = saved?.dynamicStats.find((s) => s.k === 'Trang bị');
    expect(equip?.children?.find((c) => c.k === 'Vũ khí')).toMatchObject({ v: 'Dao găm' });
  });

  it('initiateCombat: pre-existing character — sheet wins over wrong AI declaration (warnings)', async () => {
    await Character.create({
      playthroughId, worldId, userId, name: 'Hero', description: 'The protagonist', role: 'protagonist', status: 'active',
      dynamicStats: [{ k: 'Sinh lực', v: 40, t: 'pool', maxV: 100 }],
    });
    await Character.create({
      playthroughId, worldId, userId, name: 'Goblin', description: 'An enemy', role: 'npc', status: 'active',
      dynamicStats: [{ k: 'Sinh lực', v: 25, t: 'pool', maxV: 30 }],
    });

    const tool = makeInitiateCombatTool(playthroughId, chapterId);
    const result = (await tool.execute!(
      {
        context: 'Ambush',
        protagonistHp: { currentHp: 99, maxHp: 999 },
        enemies: [{ characterName: 'Goblin', currentHp: 30, maxHp: 30 }],
        availableActions: ['Attack', 'Defend', 'Flee'],
      },
      {} as never,
    )) as any;
    expect(result.initiated).toBe(true);
    expect(result.warnings?.join(' ')).toMatch(/Hero/);
    expect(result.warnings?.join(' ')).toMatch(/Goblin/);

    const encounter = await CombatEncounter.findById(result.combatId).lean();
    const hero = encounter?.combatants.find((c) => c.name === 'Hero');
    const goblin = encounter?.combatants.find((c) => c.name === 'Goblin');
    expect(hero).toMatchObject({ currentHp: 40, maxHp: 100 });
    expect(goblin).toMatchObject({ currentHp: 25, maxHp: 30 });
  });

  it('initiateCombat: character created THIS chapter — AI declaration trusted; no-health enemy uses declared HP', async () => {
    await Character.create({
      playthroughId, worldId, userId, name: 'Hero', description: 'The protagonist', role: 'protagonist', status: 'active',
      dynamicStats: [{ k: 'Sinh lực', v: 90, t: 'pool', maxV: 90 }],
    });
    await Character.create({
      playthroughId, worldId, userId, name: 'FreshBoss', description: 'Just created', role: 'npc', status: 'active',
      createdInChapterId: chapterId,
      dynamicStats: [{ k: 'Sinh lực', v: 500, t: 'pool', maxV: 500 }],
    });
    await Character.create({
      playthroughId, worldId, userId, name: 'Ghost', description: 'No health stat', role: 'npc', status: 'active',
      dynamicStats: [{ k: 'Chức danh', v: 'Bóng ma', t: 'text' }],
    });

    const tool = makeInitiateCombatTool(playthroughId, chapterId);
    const result = (await tool.execute!(
      {
        context: 'Boss fight',
        protagonistHp: { currentHp: 90, maxHp: 90 },
        enemies: [
          { characterName: 'FreshBoss', currentHp: 200, maxHp: 800 },
          { characterName: 'Ghost', currentHp: 45, maxHp: 60 },
        ],
        availableActions: ['Attack', 'Defend', 'Flee'],
      },
      {} as never,
    )) as any;
    expect(result.initiated).toBe(true);

    const encounter = await CombatEncounter.findById(result.combatId).lean();
    expect(encounter?.combatants.find((c) => c.name === 'FreshBoss')).toMatchObject({ currentHp: 200, maxHp: 800 });
    expect(encounter?.combatants.find((c) => c.name === 'Ghost')).toMatchObject({ currentHp: 45, maxHp: 60 });

    // No sheet statistic was invented for Ghost.
    const ghost = await Character.findOne({ playthroughId, name: 'Ghost' }).lean();
    expect(ghost?.dynamicStats.map((s) => s.k)).toEqual(['Chức danh']);
  });

  it('createSpecialItem rejects unknown category and invalid enum fields', async () => {
    const tool = makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, '[[special:Wave Slash:rare]]');
    const badCategory = (await tool.execute!(
      { name: 'Wave Slash', description: 'A technique', category: 'Nope', rarity: 'rare', whyItMatters: WHY },
      {} as never,
    )) as any;
    expect(badCategory.error).toMatch(/no special-item template matches category/);

    // A missing required field no longer rejects the whole creation — it is
    // default-filled with a warning (see the dedicated test below). A
    // genuinely invalid enum value still rejects so the model can resend.
    const badEnum = (await tool.execute!(
      { name: 'Wave Slash', description: 'A technique', category: 'Technique', rarity: 'rare', whyItMatters: WHY, customFields: { Power: 50, Rank: 'Z' } },
      {} as never,
    )) as any;
    expect(badEnum.error).toMatch(/not one of: A, B/);
  });

  it('createSpecialItem resolves near-match category, field keys, and enum values to canonical template terms', async () => {
    const tool = makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, '[[special:Wave Slash:rare]]');
    const result = (await tool.execute!(
      {
        name: 'Wave Slash',
        description: 'A technique',
        // Extra whitespace + different case than the stored 'Technique'.
        category: ' technique ',
        rarity: 'rare',
        whyItMatters: WHY,
        // Field keys and enum values also arrive with harmless casing drift.
        customFields: { power: '50', rank: 'a' },
      },
      {} as never,
    )) as any;

    expect(result.error).toBeUndefined();
    expect(result.specialItemId).toBeDefined();
    expect(result.category).toBe('Technique');

    const { SpecialItem } = await import('../../models/SpecialItem');
    const saved = await SpecialItem.findById(result.specialItemId).lean();
    expect(saved?.category).toBe('Technique');
    expect(saved?.customFields).toEqual({ Power: 50, Rank: 'A' });
  });

  it('createSpecialItem accepts a Vietnamese category without diacritics and stores the canonical form', async () => {
    await SpecialItemTemplate.create({
      worldId,
      category: 'Kỹ pháp',
      description: 'Vietnamese techniques',
      fields: [{ name: 'Sát thương', type: 'number', required: true }],
    });
    const tool = makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, '[[special:Song Kiếm:rare]]');
    const result = (await tool.execute!(
      {
        name: 'Song Kiếm',
        description: 'Twin swords technique',
        category: 'Ky phap',
        rarity: 'rare',
        whyItMatters: WHY,
        customFields: { 'sat thuong': 77 },
      },
      {} as never,
    )) as any;

    expect(result.error).toBeUndefined();
    const { SpecialItem } = await import('../../models/SpecialItem');
    const saved = await SpecialItem.findById(result.specialItemId).lean();
    expect(saved?.category).toBe('Kỹ pháp');
    expect(saved?.customFields).toEqual({ 'Sát thương': 77 });
  });

  it('createSpecialItem still rejects a truly unknown category and a genuinely invalid enum value', async () => {
    const tool = makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, '[[special:Wave Slash:rare]]');

    const unknown = (await tool.execute!(
      {
        name: 'Wave Slash', description: 'A technique', category: 'Totally Different', rarity: 'rare', whyItMatters: WHY,
        customFields: { Power: 50, Rank: 'A' },
      },
      {} as never,
    )) as any;
    expect(unknown.error).toMatch(/no special-item template matches category/);

    const badEnum = (await tool.execute!(
      {
        name: 'Wave Slash', description: 'A technique', category: 'Technique', rarity: 'rare', whyItMatters: WHY,
        customFields: { Power: 50, Rank: 'Z' },
      },
      {} as never,
    )) as any;
    expect(badEnum.error).toMatch(/not one of: A, B/);
  });

  it('createSpecialItem defaults a missing required field instead of losing the whole creation', async () => {
    const tool = makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, '[[special:Wave Slash:rare]]');
    const result = (await tool.execute!(
      {
        name: 'Wave Slash', description: 'A technique', category: 'Technique', rarity: 'rare', whyItMatters: WHY,
        // Rank is required by the template but omitted by the model.
        customFields: { Power: 50 },
      },
      {} as never,
    )) as any;

    expect(result.error).toBeUndefined();
    expect(result.specialItemId).toBeDefined();
    expect(result.warnings?.join(' ')).toMatch(/Rank/);

    const { SpecialItem } = await import('../../models/SpecialItem');
    const saved = await SpecialItem.findById(result.specialItemId).lean();
    expect(saved?.customFields).toEqual({ Power: 50, Rank: 'A' });
  });

  it('createSpecialItem on a legacy world with no templates rejects with an actionable message (no orphan)', async () => {
    const legacy = await World.create({
      mapScale: 'world', name: 'Legacy World', description: 'Pre-mandatory templates', genre: 'fantasy', userId,
    } as never);
    const pt = await Playthrough.create({ name: 'Legacy Run', worldId: legacy._id, userId });
    const tool = makeCreateSpecialItemTool(pt._id.toString(), legacy._id.toString(), userId, chapterId, '[[special:Wave Slash:rare]]');
    const result = (await tool.execute!(
      { name: 'Wave Slash', description: 'A technique', category: 'Technique', rarity: 'rare', whyItMatters: WHY, customFields: { Power: 50 } },
      {} as never,
    )) as any;
    expect(result.error).toMatch(/no special-item template matches category "Technique".*\(none defined\)/);

    const { SpecialItem } = await import('../../models/SpecialItem');
    expect(await SpecialItem.countDocuments({ playthroughId: pt._id })).toBe(0);
  });

  it('createOrganization rejects unknown type; updateOrganization applies partial stats despite one unknown key', async () => {
    const createTool = makeCreateOrganizationTool(playthroughId, worldId, userId, chapterId, '[[org:Azure Guild]]');
    const badType = (await createTool.execute!(
      { name: 'Azure Guild', description: 'Merchants', type: 'pirates', whyItMatters: WHY },
      {} as never,
    )) as any;
    expect(badType.error).toMatch(/no organization template matches type/);

    const good = (await createTool.execute!(
      {
        name: 'Azure Guild', description: 'Merchants', type: 'guild', whyItMatters: WHY,
        dynamicStats: { 'Ảnh hưởng': 33 },
      },
      {} as never,
    )) as any;
    expect(good.organizationId).toBeDefined();
    const org = await Organization.findById(good.organizationId).lean();
    expect(org?.dynamicStats.map((s) => s.k)).toEqual(['Ảnh hưởng']);

    const updateTool = makeUpdateOrganizationTool(playthroughId);
    const updated = (await updateTool.execute!(
      {
        organizationName: 'Azure Guild',
        goals: 'Dominate river trade',
        updates: [
          { key: 'Nope', value: 1 },
          { key: 'Ảnh hưởng', value: 44 },
        ],
      },
      {} as never,
    )) as any;
    // Regression: previously this combination reported failure and lost the
    // profile save because warnings count equalled updates count.
    expect(updated.updated).toBe(true);
    const after = await Organization.findById(good.organizationId).lean();
    expect(after?.goals).toBe('Dominate river trade');
    expect(after?.dynamicStats.find((s) => s.k === 'Ảnh hưởng')).toMatchObject({ v: 44 });
  });

  it('dropped invalid subset values do not persist as empty stats', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, '[[char:Mira]]');
    const result = (await tool.execute!(
      {
        name: 'Mira', description: 'Afraid of nothing', role: 'npc', significance: 'supporting', whyItMatters: WHY,
        // 'Sinh lực' gets a non-numeric pool value (invalid → dropped) and
        // 'Sức mạnh' a valid sibling value that must survive.
        dynamicStats: { 'Sinh lực': 'lots', 'Sức mạnh': 12 },
      },
      {} as never,
    )) as any;
    expect(result.characterId).toBeDefined();
    expect(result.warnings?.join(' ')).toMatch(/Sinh lực.*dropped/);

    const saved = await Character.findById(result.characterId).lean();
    const keys = (saved?.dynamicStats ?? []).map((s) => s.k);
    // Regression: the dropped pool used to persist as { k:'Sinh lực', v:'' }.
    expect(keys).not.toContain('Sinh lực');
    expect(keys).toContain('Sức mạnh');
  });

  it('updateOrganization bare pool value keeps the existing cap; maxV moves it explicitly', async () => {
    const createTool = makeCreateOrganizationTool(playthroughId, worldId, userId, chapterId, '[[org:Azure Guild]]');
    const good = (await createTool.execute!(
      {
        name: 'Azure Guild', description: 'Merchants', type: 'guild', whyItMatters: WHY,
        dynamicStats: { 'Ngân khố': { value: 800, maxV: 1000 } },
      },
      {} as never,
    )) as any;
    const orgId = good.organizationId;
    const before = await Organization.findById(orgId).lean();
    expect(before?.dynamicStats.find((s) => s.k === 'Ngân khố')).toMatchObject({ v: 800, maxV: 1000 });

    const updateTool = makeUpdateOrganizationTool(playthroughId);
    const result = (await updateTool.execute!(
      { organizationName: 'Azure Guild', updates: [{ key: 'Ngân khố', value: 600 }] },
      {} as never,
    )) as any;
    expect(result.updated).toBe(true);
    const after = await Organization.findById(orgId).lean();
    // Regression: a bare update previously reset the cap to the value (600/600).
    expect(after?.dynamicStats.find((s) => s.k === 'Ngân khố')).toMatchObject({ v: 600, maxV: 1000 });

    // A bare value above the current cap clamps instead of raising it.
    const above = (await updateTool.execute!(
      { organizationName: 'Azure Guild', updates: [{ key: 'Ngân khố', value: 5000 }] },
      {} as never,
    )) as any;
    expect(above.updated).toBe(true);
    expect(above.errors?.join(' ')).toMatch(/clamped/);
    const clampedDoc = await Organization.findById(orgId).lean();
    expect(clampedDoc?.dynamicStats.find((s) => s.k === 'Ngân khố')).toMatchObject({ v: 1000, maxV: 1000 });

    // Explicit maxV (the tool's second channel) is the only way the cap moves.
    const capped = (await updateTool.execute!(
      { organizationName: 'Azure Guild', updates: [{ key: 'Ngân khố', value: 500, maxV: 2000 }] },
      {} as never,
    )) as any;
    expect(capped.updated).toBe(true);
    const moved = await Organization.findById(orgId).lean();
    expect(moved?.dynamicStats.find((s) => s.k === 'Ngân khố')).toMatchObject({ v: 500, maxV: 2000 });
  });

  it('updateOrganization with an unknown type rejects atomically (sibling fields untouched)', async () => {
    const createTool = makeCreateOrganizationTool(playthroughId, worldId, userId, chapterId, '[[org:Azure Guild]]');
    const good = (await createTool.execute!(
      { name: 'Azure Guild', description: 'Original', goals: 'Trade', type: 'guild', whyItMatters: WHY },
      {} as never,
    )) as any;

    const updateTool = makeUpdateOrganizationTool(playthroughId);
    const bad = (await updateTool.execute!(
      {
        organizationName: 'Azure Guild',
        type: 'pirates',
        description: 'Changed in the same call',
        goals: 'Plunder',
      },
      {} as never,
    )) as any;
    expect(bad.updated).toBe(false);
    expect(bad.error).toMatch(/Cannot change type to "pirates"/);

    const after = await Organization.findById(good.organizationId).lean();
    expect(after?.type).toBe('guild');
    expect(after?.description).toBe('Original');
    expect(after?.goals).toBe('Trade');
  });

  it('initiateCombat: same-chapter declaration above the template ceiling is clamped', async () => {
    await Character.create({
      playthroughId, worldId, userId, name: 'Hero', description: 'The protagonist', role: 'protagonist', status: 'active',
      dynamicStats: [{ k: 'Sinh lực', v: 90, t: 'pool', maxV: 90 }],
    });
    await Character.create({
      playthroughId, worldId, userId, name: 'FreshBoss', description: 'Just created', role: 'npc', status: 'active',
      createdInChapterId: chapterId,
      dynamicStats: [{ k: 'Sinh lực', v: 500, t: 'pool', maxV: 500 }],
    });

    const tool = makeInitiateCombatTool(playthroughId, chapterId);
    const result = (await tool.execute!(
      {
        context: 'Boss fight',
        protagonistHp: { currentHp: 90, maxHp: 90 },
        // Template ceiling for 'Sinh lực' is 1000; the declaration claims 5000.
        enemies: [{ characterName: 'FreshBoss', currentHp: 4000, maxHp: 5000 }],
        availableActions: ['Attack', 'Defend', 'Flee'],
      },
      {} as never,
    )) as any;
    expect(result.initiated).toBe(true);

    const encounter = await CombatEncounter.findById(result.combatId).lean();
    expect(encounter?.combatants.find((c) => c.name === 'FreshBoss')).toMatchObject({ currentHp: 1000, maxHp: 1000 });
  });

  it('initiateCombat: number-type health stat resolves cap from template; pool wins over number', async () => {
    // A dedicated world whose health stat is a plain number (cap = template max).
    const numWorld = await World.create({
      mapScale: 'world',
      name: 'Number Health World',
      description: 'Health as a number stat',
      genre: 'fantasy',
      userId,
      resourceTemplates: [
        { key: 'Máu', type: 'number', min: 0, max: 200, defaultValue: 150 },
        { key: 'Sinh lực', type: 'pool', min: 0, max: 1000, defaultValue: 100 },
      ],
      organizationTemplates: [
        { type: 'guild', description: 'Test', defaultStats: [{ key: 'Ảnh hưởng', type: 'number', min: 0, max: 100, defaultValue: 10 }] },
      ],
    } as never);
    const pt = await Playthrough.create({ name: 'Number Run', worldId: numWorld._id, userId });
    const ptId = pt._id.toString();

    await Character.create({
      playthroughId: ptId, worldId: numWorld._id, userId, name: 'HeroN', description: 'P', role: 'protagonist', status: 'active',
      dynamicStats: [{ k: 'Máu', v: 120, t: 'number' }],
    });
    await Character.create({
      playthroughId: ptId, worldId: numWorld._id, userId, name: 'Dual', description: 'Has both', role: 'npc', status: 'active',
      dynamicStats: [
        { k: 'Máu', v: 500, t: 'number' },
        { k: 'Sinh lực', v: 33, t: 'pool', maxV: 77 },
      ],
    });

    const tool = makeInitiateCombatTool(ptId, chapterId);
    const result = (await tool.execute!(
      {
        context: 'Number world ambush',
        protagonistHp: { currentHp: 200, maxHp: 200 }, // wrong on purpose — sheet wins
        enemies: [{ characterName: 'Dual', currentHp: 500, maxHp: 500 }], // wrong on purpose — pool wins
        availableActions: ['Attack', 'Defend', 'Flee'],
      },
      {} as never,
    )) as any;
    expect(result.initiated).toBe(true);

    const encounter = await CombatEncounter.findById(result.combatId).lean();
    // Number health: current from sheet (120), cap from template max (200).
    expect(encounter?.combatants.find((c) => c.name === 'HeroN')).toMatchObject({ currentHp: 120, maxHp: 200 });
    // Pool beats number when both health stats exist.
    expect(encounter?.combatants.find((c) => c.name === 'Dual')).toMatchObject({ currentHp: 33, maxHp: 77 });
  });

  it('updateStat persists maxV alongside value for pool stats', async () => {
    const hero = await Character.create({
      playthroughId, worldId, userId, name: 'Hero2', description: 'P', role: 'npc', status: 'active',
      dynamicStats: [{ k: 'Sinh lực', v: 10, t: 'pool', maxV: 50 }],
    });
    await updateStat(hero._id.toString(), 'Sinh lực', 120, userId, playthroughId, 800);
    const saved = await Character.findById(hero._id).lean();
    expect(saved?.dynamicStats.find((s) => s.k === 'Sinh lực')).toMatchObject({ v: 120, maxV: 800 });
  });
});
