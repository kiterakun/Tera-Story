import request from 'supertest';
import { app } from '../../index';
import { registerAndGetAgent, minimalWorldPayload } from '../helpers';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Character } from '../../models/Character';
import { Item } from '../../models/Item';
import { SpecialItem } from '../../models/SpecialItem';
import { Organization } from '../../models/Organization';
import { MapNode } from '../../models/MapNode';
import { User } from '../../models/User';

describe('Chapters routes', () => {
  let agent: ReturnType<typeof request.agent>;
  let playthroughId: string;
  let worldId: string;
  let userId: string;
  let arcId: string;
  let chapterId: string;

  beforeAll(async () => {
    await User.syncIndexes();
    await Arc.syncIndexes();
    await Chapter.syncIndexes();
  });

  beforeEach(async () => {
    agent = await registerAndGetAgent({ username: 'chaptertester', email: 'chapter@test.com' });
    const user = await User.findOne({ email: 'chapter@test.com' }).orFail();
    userId = String(user._id);
    const w = await agent.post('/api/worlds').send({ name: 'ChapterWorld', genre: 'fantasy', mapScale: 'world', ...minimalWorldPayload() });
    worldId = w.body.world._id;
    const pt = await agent
      .post(`/api/worlds/${w.body.world._id}/playthroughs`)
      .send({ name: 'ChapterPlaythrough' });
    playthroughId = pt.body.playthrough._id;

    // Create arc + chapter directly via models for read-only route testing
    const arc = await Arc.create({
      title: 'Arc One',
      playthroughId: pt.body.playthrough._id,
      arcIndex: 1,
      status: 'active',
    });
    arcId = arc._id.toString();

    const chapter = await Chapter.create({
      content: 'Once upon a time...',
      arcId: arc._id,
      playthroughId: pt.body.playthrough._id,
      chapterIndex: 1,
      status: 'completed',
    });
    chapterId = chapter._id.toString();
  });

  it('GET /api/playthroughs/:playthroughId/arcs lists arcs with chapter counts', async () => {
    const res = await agent.get(`/api/playthroughs/${playthroughId}/arcs`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.arcs)).toBe(true);
    expect(res.body.arcs.length).toBe(1);
    expect(res.body.arcs[0].title).toBe('Arc One');
    expect(res.body.arcs[0].chapterCount).toBe(1);
  });

  it('GET /api/playthroughs/:playthroughId/arcs returns 404 for nonexistent playthrough', async () => {
    const res = await agent.get('/api/playthroughs/aaaaaaaaaaaaaaaaaaaaaaaa/arcs');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Playthrough not found');
  });

  it('GET /api/arcs/:arcId/chapters lists chapters in arc', async () => {
    const res = await agent.get(`/api/arcs/${arcId}/chapters`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.chapters)).toBe(true);
    expect(res.body.chapters.length).toBe(1);
    expect(res.body.chapters[0].status).toBe('completed');
  });

  it('GET /api/arcs/:arcId/chapters returns 404 for nonexistent arc', async () => {
    const res = await agent.get('/api/arcs/aaaaaaaaaaaaaaaaaaaaaaaa/chapters');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Arc not found');
  });

  it('GET /api/chapters/:id returns chapter by ID', async () => {
    const res = await agent.get(`/api/chapters/${chapterId}`);

    expect(res.status).toBe(200);
    expect(res.body.chapter.content).toBe('Once upon a time...');
  });

  it('GET /api/chapters/:id returns 404 for nonexistent chapter', async () => {
    const res = await agent.get('/api/chapters/aaaaaaaaaaaaaaaaaaaaaaaa');

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Chapter not found');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get(`/api/playthroughs/${playthroughId}/arcs`);

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('No token provided');
  });

  describe('GET /api/playthroughs/:playthroughId/chapters/:chapterId/changes', () => {
    it('summarizes new entities and travel for the chapter', async () => {
      await Character.create({
        name: 'New NPC',
        description: 'A mysterious stranger',
        role: 'npc',
        playthroughId,
        worldId,
        userId,
        createdInChapterId: chapterId,
      });
      await Item.create({ name: 'New Sword', rarity: 'rare', playthroughId, createdInChapterId: chapterId });
      await SpecialItem.create({
        name: 'New Skill',
        category: 'abilities',
        playthroughId,
        createdInChapterId: chapterId,
      });
      await Organization.create({
        name: 'New Guild',
        type: 'guild',
        worldId,
        playthroughId,
        userId,
        createdInChapterId: chapterId,
      });

      // Travel: the choice that opened THIS chapter was made at the end of
      // the PREVIOUS completed chapter — its choices carry the travelTo.
      const destination = await MapNode.create({
        name: 'Whispering Woods',
        worldId,
        playthroughId,
        level: 4,
        tierType: 'location',
        description: 'A forest',
      });
      await Chapter.create({
        content: 'Previous chapter',
        arcId,
        playthroughId,
        chapterIndex: 0,
        status: 'completed',
        choices: [{ text: 'Head into the woods', type: 'continue', travelTo: destination._id.toString() }],
      });
      await Chapter.findByIdAndUpdate(chapterId, {
        playerChoice: 'Head into the woods',
      });

      const res = await agent.get(
        `/api/playthroughs/${playthroughId}/chapters/${chapterId}/changes`,
      );

      expect(res.status).toBe(200);
      expect(res.body.newCharacters).toHaveLength(1);
      expect(res.body.newCharacters[0].name).toBe('New NPC');
      expect(res.body.newItems).toHaveLength(1);
      expect(res.body.newItems[0].name).toBe('New Sword');
      expect(res.body.newSpecialItems).toHaveLength(1);
      expect(res.body.newSpecialItems[0].name).toBe('New Skill');
      expect(res.body.newOrganizations).toHaveLength(1);
      expect(res.body.newOrganizations[0].name).toBe('New Guild');
      expect(res.body.travel).not.toBeNull();
      expect(res.body.travel.to).toBe('Whispering Woods');
    });

    it('returns no changes for a chapter that introduced nothing', async () => {
      const res = await agent.get(
        `/api/playthroughs/${playthroughId}/chapters/${chapterId}/changes`,
      );

      expect(res.status).toBe(200);
      expect(res.body.newCharacters).toEqual([]);
      expect(res.body.newItems).toEqual([]);
      expect(res.body.newSpecialItems).toEqual([]);
      expect(res.body.newOrganizations).toEqual([]);
      expect(res.body.travel).toBeNull();
    });

    it('returns 404 for a chapter that does not belong to the playthrough', async () => {
      const res = await agent.get(
        `/api/playthroughs/${playthroughId}/chapters/aaaaaaaaaaaaaaaaaaaaaaaa/changes`,
      );
      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Chapter not found');
    });
  });
});
