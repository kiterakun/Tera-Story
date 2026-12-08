import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { buildWorldSnapshot } from '../../../services/story/worldSnapshot';
import { Arc } from '../../../models/Arc';
import { Chapter } from '../../../models/Chapter';
import { Echo } from '../../../models/Echo';
import { Character } from '../../../models/Character';
import { formatDynamicStats, findHealthStat } from '../../../utils/entityStats';
import { MapNode } from '../../../models/MapNode';
import { Playthrough } from '../../../models/Playthrough';
import { World } from '../../../models/World';

describe('buildWorldSnapshot map scope', () => {
  it('includes world-level nodes and the current playthrough nodes only — never another playthroughs', async () => {
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({
      name: 'Scoped World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });

    const planet = await MapNode.create({
      worldId: world._id,
      parentId: null,
      playthroughId: null,
      level: 2,
      tierType: 'planet',
      name: 'Scoped Planet',
      pos: { x: 0.5, y: 0.5 },
    });
    const region = await MapNode.create({
      worldId: world._id,
      parentId: planet._id,
      playthroughId: null,
      level: 3,
      tierType: 'region',
      name: 'Scoped Region',
      pos: { x: 0.5, y: 0.5 },
    });

    const ptA = await Playthrough.create({ name: 'Run A', worldId: world._id, userId });
    const ptB = await Playthrough.create({ name: 'Run B', worldId: world._id, userId });

    const locA = await MapNode.create({
      worldId: world._id,
      parentId: region._id,
      playthroughId: ptA._id,
      level: 4,
      tierType: 'location',
      name: 'Alpha Camp',
      pos: { x: 0.4, y: 0.4 },
    });
    const locB = await MapNode.create({
      worldId: world._id,
      parentId: region._id,
      playthroughId: ptB._id,
      level: 4,
      tierType: 'location',
      name: 'Beta Camp',
      pos: { x: 0.6, y: 0.6 },
    });
    await Playthrough.findByIdAndUpdate(ptA._id, { $set: { currentNodeId: locA._id } });
    await Playthrough.findByIdAndUpdate(ptB._id, { $set: { currentNodeId: locB._id } });

    const snapA = await buildWorldSnapshot({
      playthroughId: ptA._id.toString(),
      playerChoice: 'go on',
      language: 'en',
    });
    const idsA = snapA.mapTree.nodes.map((n) => n.id);
    expect(idsA).toContain(planet._id.toString());
    expect(idsA).toContain(region._id.toString());
    expect(idsA).toContain(locA._id.toString());
    expect(idsA).not.toContain(locB._id.toString());
    expect(snapA.mapTree.currentNodeId).toBe(locA._id.toString());
    expect(snapA.movement?.reachable.map((r) => r.id)).not.toContain(locB._id.toString());

    // Symmetric: B's snapshot must not see A's location either.
    const snapB = await buildWorldSnapshot({
      playthroughId: ptB._id.toString(),
      playerChoice: 'go on',
      language: 'en',
    });
    const idsB = snapB.mapTree.nodes.map((n) => n.id);
    expect(idsB).toContain(locB._id.toString());
    expect(idsB).not.toContain(locA._id.toString());
  });

  it('excludes placeholder/failed chapters from arc context and bridges from the previous arc', async () => {
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({
      name: 'Bridge World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });
    const pt = await Playthrough.create({ name: 'Bridge Run', worldId: world._id, userId });

    const prevArc = await Arc.create({
      title: 'Old Arc',
      playthroughId: pt._id,
      arcIndex: 0,
      status: 'completed',
    });
    const currArc = await Arc.create({
      title: 'New Arc',
      playthroughId: pt._id,
      arcIndex: 1,
      status: 'active',
    });

    await Chapter.create({
      content: 'Old ending.',
      arcId: prevArc._id,
      playthroughId: pt._id,
      chapterIndex: 0,
      status: 'completed',
      toolsStatus: 'completed',
      choices: [
        { text: 'continue west', type: 'new_arc' },
        { text: 'stay put', type: 'continue' },
      ],
    });
    await Chapter.create({
      content: '',
      arcId: prevArc._id,
      playthroughId: pt._id,
      chapterIndex: 1,
      status: 'failed',
      toolsStatus: 'failed',
    });
    // The current chapter's placeholder, created by prepare before snapshot.
    await Chapter.create({
      content: '',
      arcId: currArc._id,
      playthroughId: pt._id,
      chapterIndex: 2,
      status: 'generating',
      toolsStatus: 'pending',
    });

    const fromId = new mongoose.Types.ObjectId();
    const toId = new mongoose.Types.ObjectId();
    await Playthrough.findByIdAndUpdate(pt._id, {
      $set: { travelStatus: { fromNodeId: fromId, toNodeId: toId, mode: 'foot' } },
    });

    const snapshot = await buildWorldSnapshot({
      playthroughId: pt._id.toString(),
      playerChoice: 'continue west',
      language: 'en',
    });

    // No completed chapters in the new arc yet — and no placeholder leakage.
    expect(snapshot.arc.recentChapters).toEqual([]);
    // Bridge = last COMPLETED chapter of the previous arc (failed one skipped),
    // carrying the choices it presented so the new arc can continue from them.
    expect(snapshot.arc.bridgeChapter?.content).toBe('Old ending.');
    expect(snapshot.arc.bridgeChapter?.choices).toEqual([
      { text: 'continue west', type: 'new_arc' },
      { text: 'stay put', type: 'continue' },
    ]);
    // The picked choice resolves structurally (type included) for the anchor.
    expect(snapshot.chosenChoice).toEqual({ text: 'continue west', type: 'new_arc' });
    // Chapter count counts completed chapters only (maturity delays).
    expect(snapshot.arc.chapterCount).toBe(1);
    expect(snapshot.travelStatus).toEqual({
      fromNodeId: fromId.toString(),
      toNodeId: toId.toString(),
      mode: 'foot',
    });
  });

  it('keeps stat structure (pool max + object children) in snapshot refs and formats it readably', async () => {
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({
      name: 'Stats World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });
    const pt = await Playthrough.create({ name: 'Stats Run', worldId: world._id, userId });
    await Character.create({
      name: 'Anh Hùng',
      role: 'protagonist',
      playthroughId: pt._id,
      worldId: world._id,
      userId,
      dynamicStats: [
        { k: 'Sinh lực', v: 40, t: 'pool', maxV: 100 },
        {
          k: 'Trang bị',
          v: '',
          t: 'object',
          children: [{ k: 'Vũ khí', v: 'Kiếm gỗ', t: 'text' }],
        },
      ],
    });

    const snapshot = await buildWorldSnapshot({
      playthroughId: pt._id.toString(),
      playerChoice: 'rest',
      language: 'vi',
    });

    const hero = snapshot.characters.find((c) => c.name === 'Anh Hùng')!;
    expect(hero.dynamicStats[0]).toMatchObject({ k: 'Sinh lực', v: 40, t: 'pool', maxV: 100 });
    expect(hero.dynamicStats[1]?.children?.[0]).toMatchObject({ k: 'Vũ khí', v: 'Kiếm gỗ', t: 'text' });

    const formatted = formatDynamicStats(hero.dynamicStats);
    expect(formatted).toContain('Sinh lực=40/100');
    expect(formatted).toContain('Trang bị={Vũ khí=Kiếm gỗ}');

    // Vietnamese health key is found via the pool/health matching, not just "hp".
    expect(findHealthStat(hero.dynamicStats)?.k).toBe('Sinh lực');
  });

  it('surfaces pending echoes in the snapshot and advances due ones to approaching', async () => {
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({
      name: 'Echo World',
      genre: 'fantasy',
      userId,
      mapScale: 'planet',
    });
    const pt = await Playthrough.create({ name: 'Echo Run', worldId: world._id, userId });

    // Due echo: target index 5 once 5 chapters are completed (model minimum
    // delay is 5, hence the chapter scaffolding below).
    await Arc.create({ title: 'Arc 1', playthroughId: pt._id, arcIndex: 0, status: 'active' });
    const arc = await Arc.findOne({ playthroughId: pt._id }).orFail();
    for (let i = 0; i < 5; i++) {
      await Chapter.create({
        content: `Chapter ${i + 1}.`,
        arcId: arc._id,
        playthroughId: pt._id,
        chapterIndex: i,
        status: 'completed',
        toolsStatus: 'completed',
      });
    }

    const due = await Echo.create({
      playthroughId: pt._id,
      triggerChapterId: new mongoose.Types.ObjectId(),
      triggerChapterIndex: 0,
      targetChapterIndex: 5,
      type: 'mercy',
      description: 'Consequence of choice: "spare the assassin"',
      status: 'planted',
      minChapterDelay: 5,
      maxChapterDelay: 10,
    });
    await Echo.create({
      playthroughId: pt._id,
      triggerChapterId: new mongoose.Types.ObjectId(),
      triggerChapterIndex: 0,
      targetChapterIndex: 12,
      type: 'betrayal',
      description: 'Future echo.',
      status: 'planted',
      minChapterDelay: 12,
      maxChapterDelay: 17,
    });

    const snapshot = await buildWorldSnapshot({
      playthroughId: pt._id.toString(),
      playerChoice: 'continue',
      language: 'en',
    });

    expect(snapshot.pendingEchoes?.map((e) => e.id)).toContain(due._id.toString());
    expect(snapshot.pendingEchoes?.length).toBeGreaterThanOrEqual(2);
    const dueAfter = await Echo.findById(due._id).orFail();
    expect(dueAfter.status).toBe('approaching');
  });
});
