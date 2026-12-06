import { tool } from 'ai';
import { z } from 'zod';
import { Chapter } from '../models/Chapter';
import { generateChoicesOutput, validateToolOutput } from './schemas';

export function makeGenerateChoicesTool(chapterId: string) {
  return tool({
    description:
      'Set the choices available to the reader at the end of the chapter',
    inputSchema: z.object({
      choices: z
        .array(
          z.object({
            text: z.string().describe('The choice text shown to the reader'),
            type: z
              .enum(['continue', 'new_arc', 'custom'])
              .describe('The type of choice'),
            travelTo: z
              .string()
              .optional()
              .describe(
                'Optional MapNode ID to travel to when this choice is selected (any tier). Use an id from the LOCATION GRAPH / movement block.'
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
    execute: async ({ choices }) => {
      await Chapter.findByIdAndUpdate(chapterId, { choices });

      return validateToolOutput({ choices }, generateChoicesOutput, 'generateChoices');
    },
  });
}
