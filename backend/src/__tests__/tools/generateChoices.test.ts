import mongoose from 'mongoose';
import { describe, it, expect, beforeEach } from 'vitest';
import { makeGenerateChoicesTool } from '../../tools/generateChoices';
import { World } from '../../models/World';
import { Playthrough } from '../../models/Playthrough';
import { Arc } from '../../models/Arc';
import { Chapter } from '../../models/Chapter';
import { Character } from '../../models/Character';
import { MapNode } from '../../models/MapNode';

describe('generateChoices tool validation', () => {
  let worldId: string;
  let playthroughId: string;
  let userId: mongoose.Types.ObjectId;
  let chapterId: string;
  let regionHere: mongoose.Types.ObjectId;
  let planetHere: mongoose.Types.ObjectId;
  let regionFar: mongoose.Types.ObjectId;

  beforeEach(async () => {
    userId = new mongoose.Types.ObjectId();
    const world = await World.create({ name: 'ChoiceWorld', genre: 'fantasy', userId, mapScale: 'planet' });
    worldId = world._id.toString();

    const planet = await MapNode.create({
      worldId: world._id, parentId: null, playthroughId: null, level: 2, tierType: 'planet',
      name: 'Here Planet', area: 500, areaUnit: 'km²', pos: { x: 0.5, y: 0.5 },
    });
    const region = await MapNode.create({
      worldId: world._id, parentId: planet._id, playthroughId: null, level: 3, tierType: 'region',
      name: 'Here Region', area: 100, areaUnit: 'km²', pos: { x: 0.9, y: 0.5 },
      connectedNodeIds: [planet._id],
    });
    await MapNode.findByIdAndUpdate(planet._id, { $addToSet: { connectedNodeIds: region._id } });

    const farPlanet = await MapNode.create({
      worldId: world._id, parentId: null, playthroughId: null, level: 2, tierType: 'planet',
      name: 'Far Planet', area: 500, areaUnit: 'km²', pos: { x: 0.5, y: 0.5 },
    });
    const farRegion = await MapNode.create({
      worldId: world._id, parentId: farPlanet._id, playthroughId: null, level: 3, tierType: 'region',
      name: 'Far Region', area: 100, areaUnit: 'km²', pos: { x: 0.5, y: 0.5 },
      connectedNodeIds: [farPlanet._id],
    });
    await MapNode.findByIdAndUpdate(farPlanet._id, { $addToSet: { connectedNodeIds: farRegion._id } });

    planetHere = planet._id;
    regionHere = region._id;
    regionFar = farRegion._id;

    const pt = await Playthrough.create({ name: 'Choice Run', worldId: world._id, userId });
    playthroughId = pt._id.toString();
    await Playthrough.findByIdAndUpdate(pt._id, { $set: { currentNodeId: region._id } });

    await Character.create({
      playthroughId: pt._id, worldId: world._id, userId,
      name: 'Hero', description: 'x', role: 'protagonist', status: 'active',
      dynamicStats: [], movement: { mode: 'foot', range: 10, unit: 'km', costPerKm: 1 },
    });

    const arc = await Arc.create({ title: 'Arc 1', playthroughId: pt._id, arcIndex: 0, status: 'active' });
    const chapter = await Chapter.create({
      arcId: arc._id, playthroughId: pt._id, chapterIndex: 0, content: 'x', status: 'completed',
    });
    chapterId = chapter._id.toString();
  });

  it('trims, dedupes and drops empty choice texts before persisting', async () => {
    const tool = makeGenerateChoicesTool(chapterId, playthroughId, worldId);
    const result = await tool.execute!(
      {
        choices: [
          { text: '  Go north  ', type: 'continue' },
          { text: 'Go north', type: 'custom' },
          { text: '   ', type: 'continue' },
          { text: 'Rest a while', type: 'continue' },
        ],
      },
      {} as never,
    ) as { choices: Array<{ text: string }>; warnings?: string[] };

    expect(result.choices.map((c) => c.text)).toEqual(['Go north', 'Rest a while']);
    expect(result.warnings?.length).toBeGreaterThan(0);
    const saved = await Chapter.findById(chapterId).lean();
    expect(saved?.choices?.map((c) => c.text)).toEqual(['Go north', 'Rest a while']);
  });

  it('keeps a reachable travelTo (and travelMode) and persists it', async () => {
    const tool = makeGenerateChoicesTool(chapterId, playthroughId, worldId);
    const result = await tool.execute!(
      {
        choices: [
          { text: 'Return to the planet capital', type: 'continue', travelTo: planetHere.toString(), travelMode: 'foot' },
        ],
      },
      {} as never,
    ) as { choices: Array<{ travelTo?: string; travelMode?: string }>; warnings?: string[] };

    expect(result.choices[0]?.travelTo).toBe(planetHere.toString());
    expect(result.choices[0]?.travelMode).toBe('foot');
    const saved = await Chapter.findById(chapterId).lean();
    expect(saved?.choices?.[0]).toMatchObject({ travelTo: planetHere.toString(), travelMode: 'foot' });
  });

  it('strips unreachable and bogus travel destinations with warnings', async () => {
    const tool = makeGenerateChoicesTool(chapterId, playthroughId, worldId);
    const result = await tool.execute!(
      {
        choices: [
          { text: 'Sail to the far region', type: 'continue', travelTo: regionFar.toString() },
          { text: 'Go to a made-up place', type: 'continue', travelTo: 'not-an-id' },
          { text: 'Stay here', type: 'continue', travelTo: regionHere.toString() },
        ],
      },
      {} as never,
    ) as { choices: Array<{ text: string; travelTo?: string }>; warnings?: string[] };

    expect(result.choices).toHaveLength(3);
    expect(result.choices.every((c) => c.travelTo === undefined)).toBe(true);
    expect(result.warnings).toHaveLength(3);
    const saved = await Chapter.findById(chapterId).lean();
    expect(saved?.choices?.every((c) => !c.travelTo)).toBe(true);
  });
});
