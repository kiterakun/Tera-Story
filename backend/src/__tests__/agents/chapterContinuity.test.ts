import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';

vi.mock('ai', () => ({
  streamText: vi.fn(),
  tool: vi.fn((cfg: unknown) => cfg),
  stepCountIs: vi.fn(() => () => true),
}));

import { streamText } from 'ai';
import { runContextAgent } from '../../agents/contextAgent';
import { runWriterAgent } from '../../agents/writerAgent';
import { Chapter } from '../../models/Chapter';
import type { IWorldSnapshot, IContextOutput } from '../../types/agent.types';

type MockFn = ReturnType<typeof vi.fn>;
const mockedStreamText = streamText as unknown as MockFn;

function makeSnapshot(overrides: Partial<IWorldSnapshot> = {}): IWorldSnapshot {
  return {
    world: { name: 'W', genre: 'fantasy', description: 'desc', mapScale: 'world' },
    mapTree: { scale: 'world', nodes: [], currentNodeId: null },
    characters: [],
    items: [],
    specialItems: [],
    organizations: [],
    relationships: [],
    matureConsequences: [],
    pendingEchoes: [],
    activeCombat: null,
    templates: { resource: [], locationResource: [], specialItemCategories: [] },
    arc: {
      currentArcId: 'arc',
      chapterCount: 1,
      nextChapterIndex: 1,
      recentChapters: [
        {
          chapterIndex: 0,
          content: 'The gate guard draws his sword and steps closer.',
          choices: [{ text: 'Surrender the key', type: 'continue' }],
        },
      ],
      bridgeChapter: null,
      previousArcSummaries: [],
    },
    directorSettings: { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' },
    playerChoice: 'Surrender the key',
    chosenChoice: { text: 'Surrender the key', type: 'continue' },
    language: 'en',
    ...overrides,
  } as IWorldSnapshot;
}

function makeContextOutput(overrides: Partial<IContextOutput> = {}): IContextOutput {
  return {
    outline: 'An outline that opens somewhere else entirely.',
    filteredContext: 'Filtered context.',
    activeCharacters: [],
    existingItems: [],
    existingSpecialItems: [],
    specialItemTemplateCategories: [],
    currentScene: 'A scene.',
    sceneBeats: ['Beat one.'],
    endingHook: 'A hook.',
    activeCharacterNotes: [],
    relevantPlotPoints: [],
    relationships: [],
    matureConsequences: [],
    activeCombat: null,
    organizations: [],
    arcChapterCount: 1,
    directorSettings: { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' },
    continuityAnchor: 'Guard drew his sword → surrender the key → kneeling.',
    ...overrides,
  } as IContextOutput;
}

describe('chapter continuity prompts', () => {
  beforeEach(() => {
    mockedStreamText.mockReset();
  });

  it('context agent receives a deterministic CONTINUATION ANCHOR at the top and returns continuityAnchor', async () => {
    let capturedPrompt = '';
    mockedStreamText.mockImplementation((opts: { prompt: string }) => {
      capturedPrompt = opts.prompt;
      return {
        text: Promise.resolve(
          JSON.stringify({
            outline: 'Opens with the surrender.',
            filteredContext: 'Ctx.',
            activeCharacters: [],
            activeCharacterNotes: [],
            currentScene: 'Kneeling before the guard.',
            sceneBeats: ['Surrender the key.'],
            endingHook: 'The gate opens... or not.',
            continuityAnchor: 'Sword drawn → surrender the key → kneeling.',
            relevantPlotPoints: [],
          }),
        ),
        usage: Promise.resolve({ inputTokens: 10, outputTokens: 5 }),
      };
    });

    const output = await runContextAgent({
      playthroughId: new mongoose.Types.ObjectId().toString(),
      playerChoice: 'Surrender the key',
      userId: new mongoose.Types.ObjectId().toString(),
      model: {} as never,
      language: 'en',
      snapshot: makeSnapshot(),
    });

    expect(capturedPrompt).toContain('CONTINUATION ANCHOR — HIGHEST PRIORITY');
    expect(capturedPrompt).toContain('"Surrender the key"');
    expect(capturedPrompt).toContain('The gate guard draws his sword');
    expect(capturedPrompt.indexOf('CONTINUATION ANCHOR')).toBeLessThan(capturedPrompt.indexOf('=== WORLD ==='));
    expect(output.continuityAnchor).toBe('Sword drawn → surrender the key → kneeling.');
  });

  it('writer prompt puts the anchor (prev tail + chosen action) above the outline and repeats continuity at the end', async () => {
    let capturedPrompt = '';
    mockedStreamText.mockImplementation((opts: { prompt: string }) => {
      capturedPrompt = opts.prompt;
      return {
        text: Promise.resolve('Chapter prose.'),
        usage: Promise.resolve({ promptTokens: 1, inputTokens: 1, completionTokens: 2, outputTokens: 2 }),
      };
    });

    const chapter = await Chapter.create({
      content: '',
      arcId: new mongoose.Types.ObjectId(),
      playthroughId: new mongoose.Types.ObjectId(),
      chapterIndex: 1,
      status: 'generating',
    });

    await runWriterAgent({
      contextOutput: makeContextOutput(),
      playthroughId: chapter.playthroughId.toString(),
      arcId: chapter.arcId.toString(),
      chapterId: chapter._id.toString(),
      worldId: new mongoose.Types.ObjectId().toString(),
      userId: new mongoose.Types.ObjectId().toString(),
      model: {} as never,
      language: 'en',
      proseOnly: true,
      snapshot: makeSnapshot(),
    });

    expect(capturedPrompt).toContain('CONTINUATION ANCHOR (highest priority');
    expect(capturedPrompt).toContain('The gate guard draws his sword');
    expect(capturedPrompt).toContain('Player\'s chosen action (verbatim');
    expect(capturedPrompt).toContain('"Surrender the key"');
    expect(capturedPrompt.indexOf('CONTINUATION ANCHOR')).toBeLessThan(capturedPrompt.indexOf('Outline:'));
    // Chapter index 1 must NOT carry any opening-phase directive.
    expect(capturedPrompt).not.toContain('TOP PRIORITY — OPENING CHAPTER');
    // Final-recency continuity reminder lands after the "write now" line.
    const writeNowIdx = capturedPrompt.indexOf('Write the complete chapter now.');
    const reminderIdx = capturedPrompt.indexOf('REMINDER — CONTINUITY');
    expect(writeNowIdx).toBeGreaterThan(-1);
    expect(reminderIdx).toBeGreaterThan(writeNowIdx);
  });

  it('first chapter of a new arc: bridge prose + new_arc instruction naming the chosen action', async () => {
    let capturedPrompt = '';
    mockedStreamText.mockImplementation((opts: { prompt: string }) => {
      capturedPrompt = opts.prompt;
      return {
        text: Promise.resolve('Chapter prose.'),
        usage: Promise.resolve({ promptTokens: 1, inputTokens: 1, completionTokens: 2, outputTokens: 2 }),
      };
    });

    const chapter = await Chapter.create({
      content: '',
      arcId: new mongoose.Types.ObjectId(),
      playthroughId: new mongoose.Types.ObjectId(),
      chapterIndex: 5,
      status: 'generating',
    });

    const snapshot = makeSnapshot({
      playerChoice: 'Leave the city behind',
      chosenChoice: { text: 'Leave the city behind', type: 'new_arc' },
      arc: {
        currentArcId: 'new-arc',
        chapterCount: 5,
        nextChapterIndex: 5,
        recentChapters: [],
        bridgeChapter: {
          chapterIndex: 4,
          content: 'She watches the city gates close behind her.',
          choices: [{ text: 'Leave the city behind', type: 'new_arc' }],
        },
        previousArcSummaries: [{ arcIndex: 0, title: 'Arc 1', summary: 'Old arc summary.' }],
      },
    });

    await runWriterAgent({
      contextOutput: makeContextOutput({ arcChapterCount: 0 }),
      playthroughId: chapter.playthroughId.toString(),
      arcId: chapter.arcId.toString(),
      chapterId: chapter._id.toString(),
      worldId: new mongoose.Types.ObjectId().toString(),
      userId: new mongoose.Types.ObjectId().toString(),
      model: {} as never,
      language: 'en',
      proseOnly: true,
      snapshot,
    });

    expect(capturedPrompt).toContain('She watches the city gates close behind her.');
    expect(capturedPrompt).toContain('NEW ARC — CONTINUE SEAMLESSLY');
    expect(capturedPrompt).toContain('("Leave the city behind")');
    expect(capturedPrompt).toContain('[type: new_arc]');
  });
});
