import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';

vi.mock('ai', () => ({
  streamText: vi.fn(),
}));

import { streamText } from 'ai';
import { prepareChapterGeneration } from '../../../services/story/chapterPreparation';
import { Arc } from '../../../models/Arc';
import { Chapter } from '../../../models/Chapter';
import { Character } from '../../../models/Character';
import { Playthrough } from '../../../models/Playthrough';
import { UserSettings } from '../../../models/UserSettings';
import { World } from '../../../models/World';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

async function makeScenario() {
  const userId = new mongoose.Types.ObjectId();
  await UserSettings.create({
    userId,
    language: 'en',
    aiSettings: {
      contextAgent: { provider: 'openai', model: 'gpt-4o' },
      writerAgent: { provider: 'openai', model: 'gpt-4o' },
      supportAgent: { provider: 'openai', model: 'gpt-4o' },
      imageAgent: { provider: 'openai', model: 'dall-e-3' },
    },
  });
  const world = await World.create({ name: 'Arc Close World', genre: 'fantasy', userId, mapScale: 'planet' });
  const pt = await Playthrough.create({ name: 'Run', worldId: world._id, userId });
  await Character.create({
    name: 'Hero',
    role: 'protagonist',
    description: 'A hero',
    playthroughId: pt._id,
    worldId: world._id,
    userId,
  });
  const arc = await Arc.create({ title: 'Arc 1', playthroughId: pt._id, arcIndex: 0, status: 'active' });
  await Chapter.create({
    content: 'The guard draws his sword at the gate.',
    arcId: arc._id,
    playthroughId: pt._id,
    chapterIndex: 0,
    status: 'completed',
    toolsStatus: 'completed',
    choices: [{ text: 'Leave the city behind', type: 'new_arc' }],
  });
  return { userId, pt, arc };
}

describe('prepareChapterGeneration — new_arc arc close summary', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('persists the LLM summary when the model responds', async () => {
    mockedStreamText.mockImplementation(() => ({
      text: Promise.resolve('LLM SUMMARY: the hero reaches the gate and chooses to leave the city behind.'),
    }));
    const { userId, pt, arc } = await makeScenario();

    const prep = await prepareChapterGeneration(
      pt._id.toString(),
      'Leave the city behind',
      userId.toString(),
      { type: 'new_arc' },
    );

    const closed = await Arc.findById(arc._id).lean();
    expect(closed?.status).toBe('completed');
    expect(closed?.summary).toBe('LLM SUMMARY: the hero reaches the gate and chooses to leave the city behind.');
    expect(prep.arc.arcIndex).toBe(1);
    expect(prep.chosenChoice?.type).toBe('new_arc');
  });

  it('falls back to the excerpt when the LLM call fails, without blocking generation', async () => {
    mockedStreamText.mockImplementation(() => ({
      text: Promise.reject(new Error('provider down')),
    }));
    const { userId, pt, arc } = await makeScenario();

    const prep = await prepareChapterGeneration(
      pt._id.toString(),
      'Leave the city behind',
      userId.toString(),
      { type: 'new_arc' },
    );

    const closed = await Arc.findById(arc._id).lean();
    expect(closed?.status).toBe('completed');
    expect(closed?.summary).toContain('The guard draws his sword at the gate.');
    expect(closed?.summary).toContain('"Leave the city behind" (new_arc)');
    expect(prep.arc.arcIndex).toBe(1);
    expect(prep.chapter.status).toBe('generating');
  });
});
