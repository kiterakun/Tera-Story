import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { makeSummarizeArcTool } from '../../tools/summarizeArc';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Playthrough } from '../../models/Playthrough';
import { World } from '../../models/World';

describe('makeSummarizeArcTool', () => {
  it('closes the scoped active arc and opens the next one; second call is a no-op failure', async () => {
    const userId = new mongoose.Types.ObjectId();
    const world = await World.create({ name: 'Arc Tool World', genre: 'fantasy', userId, mapScale: 'world' });
    const pt = await Playthrough.create({ name: 'Arc Run', worldId: world._id, userId });
    const arc = await Arc.create({ title: 'Arc 1', playthroughId: pt._id, arcIndex: 0, status: 'active' });
    // The tool refuses to close an arc with no chapters (double-close guard).
    await Chapter.create({ arcId: arc._id, playthroughId: pt._id, chapterIndex: 0, status: 'completed', content: 'The hero set out.' });

    const tool = makeSummarizeArcTool({ playthroughId: pt._id.toString(), arcId: arc._id.toString() });
    const execute = tool.execute as unknown as (args: { summary: string }) => Promise<Record<string, unknown>>;

    const first = await execute({ summary: 'The hero journeyed north.' });
    expect(first).toMatchObject({ summarized: true, arcId: arc._id.toString() });

    const closed = await Arc.findById(arc._id).orFail();
    expect(closed.status).toBe('completed');
    expect(closed.summary).toBe('The hero journeyed north.');

    const next = await Arc.findOne({ playthroughId: pt._id, status: 'active' }).orFail();
    expect(next.arcIndex).toBe(1);

    // Re-calling must not complete anything else or bump indexes.
    const second = await execute({ summary: 'again' });
    expect(second.summarized).toBe(false);
    const activeCount = await Arc.countDocuments({ playthroughId: pt._id, status: 'active' });
    expect(activeCount).toBe(1);
  });
});
