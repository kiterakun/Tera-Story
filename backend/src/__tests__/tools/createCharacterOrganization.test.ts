import { describe, it, expect, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';

// Mock the image queue so tests don't hit providers or the queue drainer.
const { queueImageGeneration } = vi.hoisted(() => ({ queueImageGeneration: vi.fn() }));
vi.mock('../../services/imageService', () => ({ queueImageGeneration }));

import { makeCreateCharacterTool } from '../../tools/createCharacter';
import { makeCreateOrganizationTool } from '../../tools/createOrganization';
import { World } from '../../models/World';

describe('create tools — image prompt inputs', () => {
  let playthroughId: string;
  let userId: string;
  let worldId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    playthroughId = new mongoose.Types.ObjectId().toString();
    userId = new mongoose.Types.ObjectId().toString();
    // initializeDynamicStats / initializeOrganizationDynamicStats require a
    // real World row (they throw "World not found" otherwise).
    const world = await World.create({
      mapScale: 'world', name: 'ImageTestWorld', description: 'A test world',
      genre: 'fantasy', userId,
    });
    worldId = world._id.toString();
  });

  it('createCharacter queues a portrait composed of description + appearance', async () => {
    const tool = makeCreateCharacterTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      name: 'Mira', description: 'A masked stranger', role: 'npc', significance: 'key',
      whyItMatters: 'Recurring informant who will guide the protagonist through the city',
      appearance: 'Hooded, face hidden by a porcelain mask',
    }, {} as never) as { characterId?: string };

    expect(result.characterId).toBeDefined();
    expect(queueImageGeneration).toHaveBeenCalledTimes(1);
    expect(queueImageGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Mira',
        description: expect.stringContaining('porcelain mask'),
      }),
      'character',
      result.characterId,
      worldId,
      userId,
    );
    const queuedDescription = queueImageGeneration.mock.calls[0]![0].description as string;
    expect(queuedDescription).toContain('A masked stranger');
  });

  it('createOrganization queues a crest prompt with the org type as category', async () => {
    const tool = makeCreateOrganizationTool(playthroughId, worldId, userId);
    const result = await tool.execute!({
      name: 'Azure Guild', description: 'Merchants controlling the trade routes', type: 'guild',
      whyItMatters: 'Controls river trade and will bargain with the protagonist for passage',
    }, {} as never) as { organizationId?: string };

    expect(result.organizationId).toBeDefined();
    expect(queueImageGeneration).toHaveBeenCalledTimes(1);
    expect(queueImageGeneration).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Azure Guild', category: 'guild' }),
      'organization',
      result.organizationId,
      worldId,
      userId,
    );
  });
});
