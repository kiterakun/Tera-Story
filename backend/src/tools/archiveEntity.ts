import { tool } from 'ai';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Character } from '../models/Character';
import { Item } from '../models/Item';
import { SpecialItem } from '../models/SpecialItem';
import { MapNode } from '../models/MapNode';
import { Playthrough } from '../models/Playthrough';
import { CombatEncounter } from '../models/CombatEncounter';
import { archiveEntityOutput, validateToolOutput } from './schemas';

/**
 * Archive an entity by name (or by id when names are ambiguous — location
 * names are only unique per parent). Hard guards: the protagonist and any
 * active-combat participant can never be archived (generation requires a
 * findable protagonist), and neither can the current node or a pending
 * travel destination (archiving them silently teleports structured state).
 */
export function makeArchiveEntityTool(playthroughId: string) {
  return tool({
    description:
      'Archive an entity (character, item, special-item, or location) that is no longer relevant to the story. Use when a character dies permanently, an item is fully consumed/destroyed, or a location becomes irrelevant. Archived entities are removed from active context but preserved for the archive viewer. NEVER archive the protagonist, an active combatant, the current location, or a travel destination.',
    inputSchema: z.object({
      entityType: z
        .enum(['character', 'item', 'special-item', 'location'])
        .describe('Type of entity to archive'),
      entityName: z.string().describe('Name of the entity to archive'),
      entityId: z
        .string()
        .optional()
        .describe('Optional entity id (preferred for locations whose names repeat under different parents)'),
      reason: z
        .string()
        .optional()
        .describe('Reason for archiving'),
    }),
    execute: async ({ entityType, entityName, entityId, reason }) => {
      const fail = (error: string) =>
        validateToolOutput({ archived: false, error }, archiveEntityOutput, 'archiveEntity');
      const now = new Date();
      const byId = entityId && mongoose.isValidObjectId(entityId) ? entityId : undefined;

      if (entityType === 'character') {
        const character = byId
          ? await Character.findById(byId).lean()
          : await Character.findOne({ playthroughId, name: entityName, archivedAt: null }).lean();
        if (!character || character.playthroughId.toString() !== playthroughId) {
          return fail(`character "${entityName}" not found or already archived`);
        }
        if (character.role === 'protagonist') {
          return fail('The protagonist can never be archived — the story requires a protagonist.');
        }
        const fighting = await CombatEncounter.exists({
          playthroughId,
          status: 'active',
          'combatants.characterId': character._id,
        });
        if (fighting) {
          return fail(`"${entityName}" is an active combatant — archiving mid-combat would desync the encounter.`);
        }
        await Character.findByIdAndUpdate(character._id, { $set: { archivedAt: now } });
      } else if (entityType === 'item') {
        const item = byId
          ? await Item.findById(byId).lean()
          : await Item.findOne({ playthroughId, name: entityName, archivedAt: null }).lean();
        if (!item || item.playthroughId.toString() !== playthroughId) {
          return fail(`item "${entityName}" not found or already archived`);
        }
        await Item.findByIdAndUpdate(item._id, { $set: { archivedAt: now } });
      } else if (entityType === 'special-item') {
        const item = byId
          ? await SpecialItem.findById(byId).lean()
          : await SpecialItem.findOne({ playthroughId, name: entityName, archivedAt: null }).lean();
        if (!item || item.playthroughId.toString() !== playthroughId) {
          return fail(`special-item "${entityName}" not found or already archived`);
        }
        await SpecialItem.findByIdAndUpdate(item._id, { $set: { archivedAt: now } });
      } else {
        // location
        let node;
        if (byId) {
          node = await MapNode.findById(byId).lean();
          if (!node || node.playthroughId?.toString() !== playthroughId) {
            return fail(`location "${entityName}" not found or already archived`);
          }
        } else {
          const matches = await MapNode.find({ playthroughId, name: entityName, archivedAt: null }).lean();
          if (matches.length === 0) {
            return fail(`location "${entityName}" not found or already archived`);
          }
          if (matches.length > 1) {
            return fail(
              `Location name "${entityName}" matches ${matches.length} places under different parents — pass entityId (from the LOCATION GRAPH) to archive the intended one.`,
            );
          }
          node = matches[0]!;
        }
        if (!node) {
          return fail(`location "${entityName}" not found or already archived`);
        }
        const playthrough = await Playthrough.findById(playthroughId)
          .select('currentNodeId travelStatus')
          .lean();
        const nodeId = node._id.toString();
        if (playthrough?.currentNodeId?.toString() === nodeId) {
          return fail(`"${entityName}" is the current location — travel away before archiving it.`);
        }
        if (
          playthrough?.travelStatus?.toNodeId?.toString() === nodeId ||
          playthrough?.travelStatus?.fromNodeId?.toString() === nodeId
        ) {
          return fail(`"${entityName}" is part of the pending journey — archiving it would strand the travel state.`);
        }
        await MapNode.findByIdAndUpdate(node._id, { $set: { archivedAt: now } });
      }

      return validateToolOutput(
        { archived: true, entityType, entityName, reason },
        archiveEntityOutput,
        'archiveEntity',
      );
    },
  });
}
