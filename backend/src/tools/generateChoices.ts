import { tool } from 'ai';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Chapter } from '../models/Chapter';
import { Playthrough } from '../models/Playthrough';
import { Character } from '../models/Character';
import { MapNode, visibleMapNodeFilter } from '../models/MapNode';
import { DEFAULT_MOVEMENT, type IMovement } from '../types/character.types';
import { buildMovementGraph, reachableWithin } from '../services/story/movementGraph';
import { generateChoicesOutput, validateToolOutput } from './schemas';

type RawChoice = {
  text: string;
  type: 'continue' | 'new_arc' | 'custom';
  travelTo?: string;
  travelMode?: IMovement['mode'];
};

/**
 * Choices are the contract with the NEXT chapter: travel destinations are
 * validated here (exists, in this playthrough's visible scope, reachable
 * from the current node under the choice's effective movement) instead of
 * failing silently a chapter later after the prose already promised them.
 * Invalid travel is stripped (the choice text stays); problems are returned
 * as `warnings` so the model can fix them in a follow-up step.
 */
export function makeGenerateChoicesTool(chapterId: string, playthroughId: string, worldId: string) {
  return tool({
    description:
      'Set the choices available to the reader at the end of the chapter. Choice types: `continue` = same arc, story flows on; `new_arc` = end the current arc and open a new one next chapter (use sparingly, only at a natural arc climax — never together with summarizeArc in the same chapter); `custom` = open-ended player action (the reader types their own action; this plants delayed echoes). `travelTo` must be a node id from the reachable list / LOCATION GRAPH; unreachable destinations are stripped automatically.',
    inputSchema: z.object({
      choices: z
        .array(
          z.object({
            text: z.string().describe('The choice text shown to the reader'),
            type: z
              .enum(['continue', 'new_arc', 'custom'])
              .describe('continue = same arc | new_arc = close this arc, open a new one next chapter | custom = open-ended player action'),
            travelTo: z
              .string()
              .optional()
              .describe(
                'Optional MapNode ID to travel to when this choice is selected (any tier). Use an id from the reachable-by-movement list in the LOCATION GRAPH.'
              ),
            travelMode: z
              .enum(['foot', 'mount', 'flight', 'swim', 'teleport', 'portal', 'custom'])
              .optional()
              .describe(
                'Optional movement mode used for this travel (defaults to the protagonist movement mode). Use teleport/portal only for special events.'
              ),
          })
        )
        .describe('Array of 3-4 meaningful choices for the reader'),
    }),
    execute: async ({ choices }: { choices: RawChoice[] }) => {
      const warnings: string[] = [];

      // Normalise texts: trim, drop empties, dedupe (later exact-text matches
      // would otherwise always pick the first duplicate).
      const seen = new Set<string>();
      const normalized: RawChoice[] = [];
      for (const choice of choices) {
        const text = choice.text.trim();
        if (!text) {
          warnings.push('Dropped a choice with empty text.');
          continue;
        }
        if (seen.has(text)) {
          warnings.push(`Dropped duplicate choice "${text}".`);
          continue;
        }
        seen.add(text);
        normalized.push({ ...choice, text });
      }
      if (normalized.length > 4) {
        warnings.push(`Kept only the first 4 of ${normalized.length} choices.`);
        normalized.length = 4;
      }

      // Validate travel destinations against the scoped movement graph.
      const needsTravelCheck = normalized.some((c) => c.travelTo);
      if (needsTravelCheck) {
        const playthrough = await Playthrough.findById(playthroughId).select('currentNodeId worldId').lean();
        const protagonist = await Character.findOne({ playthroughId, role: 'protagonist' })
          .select('movement')
          .lean();
        const baseMove: IMovement = protagonist?.movement ?? DEFAULT_MOVEMENT;
        const effectiveWorldId = playthrough?.worldId?.toString() ?? worldId;
        const nodes = await MapNode.find(visibleMapNodeFilter(effectiveWorldId, playthroughId)).lean();
        const graph = buildMovementGraph(nodes);
        const nodeIds = new Set(graph.keys());

        let currentId = playthrough?.currentNodeId?.toString() ?? null;
        if (!currentId || !nodeIds.has(currentId)) {
          const top = nodes.find((n) => !n.parentId) ?? nodes[0];
          currentId = top?._id.toString() ?? null;
        }

        const reachByMode = new Map<string, Set<string>>();
        const reachableFor = (mode?: IMovement['mode']): Set<string> => {
          const key = mode ?? '';
          const cached = reachByMode.get(key);
          if (cached) return cached;
          const move: IMovement = mode ? { ...baseMove, mode } : baseMove;
          const reach = currentId ? reachableWithin(currentId, move, graph) : new Map();
          const set = new Set(reach.keys());
          reachByMode.set(key, set);
          return set;
        };

        for (const choice of normalized) {
          if (!choice.travelTo) continue;
          const destId = choice.travelTo.trim();
          const strip = (reason: string) => {
            warnings.push(`Choice "${choice.text}": ${reason} — travel removed.`);
            delete choice.travelTo;
            delete choice.travelMode;
          };
          if (!mongoose.Types.ObjectId.isValid(destId)) {
            strip(`travelTo "${destId}" is not a valid node id`);
          } else if (!nodeIds.has(destId)) {
            strip('travel destination is not in this story’s visible map scope');
          } else if (destId === currentId) {
            strip('travel destination is the current node');
          } else if (!reachableFor(choice.travelMode).has(destId)) {
            strip('travel destination is not reachable with the protagonist’s movement');
          } else {
            choice.travelTo = destId;
          }
        }
      }

      if (normalized.length > 0) {
        const updated = await Chapter.findByIdAndUpdate(
          chapterId,
          { choices: normalized },
          { returnDocument: 'after' },
        ).lean();
        if (!updated) warnings.push('Chapter not found — choices were not saved.');
      }

      return validateToolOutput(
        { choices: normalized, ...(warnings.length > 0 ? { warnings } : {}) },
        generateChoicesOutput,
        'generateChoices',
      );
    },
  });
}
