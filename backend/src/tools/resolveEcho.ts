import { tool } from 'ai';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Echo } from '../models/Echo';
import { Playthrough } from '../models/Playthrough';
import { User } from '../models/User';
import { resolveEchoOutput, validateToolOutput } from './schemas';

/**
 * Resolve a pending echo IN-STORY: when the chapter just written pays off a
 * delayed consequence, the writer calls this with the echo id (from the
 * PENDING ECHOES block) and how it played out. Scoped to the playthrough
 * and guarded against double-resolution (counters only bump once).
 */
export function makeResolveEchoTool(playthroughId: string, userId: string) {
  return tool({
    description:
      'Mark a pending echo as resolved because THIS chapter paid it off. Pass the echo id from the PENDING ECHOES block and a short narrative of how it came due in the story.',
    inputSchema: z.object({
      echoId: z.string().describe('The pending echo id to resolve'),
      narrative: z.string().describe('How the echo came due in this chapter (1-2 sentences)'),
    }),
    execute: async ({ echoId, narrative }) => {
      if (!mongoose.isValidObjectId(echoId)) {
        return validateToolOutput(
          { resolved: false, error: `Invalid echo id "${echoId}"` },
          resolveEchoOutput,
          'resolveEcho',
        );
      }

      const echo = await Echo.findOneAndUpdate(
        { _id: echoId, playthroughId, status: { $ne: 'resolved' } },
        { $set: { status: 'resolved', narrative, resolvedAt: new Date() } },
        { returnDocument: 'after' },
      );

      if (!echo) {
        const existing = await Echo.findOne({ _id: echoId, playthroughId }).lean();
        return validateToolOutput(
          {
            resolved: false,
            error: existing ? 'Echo already resolved' : 'Echo not found in this playthrough',
          },
          resolveEchoOutput,
          'resolveEcho',
        );
      }

      await Playthrough.findByIdAndUpdate(playthroughId, { $inc: { echoesResolvedCount: 1 } });
      try {
        await User.findByIdAndUpdate(userId, { $inc: { totalEchoesResolved: 1 } });
      } catch (err) {
        console.error('Failed to increment totalEchoesResolved:', err);
      }

      return validateToolOutput({ resolved: true, echoId }, resolveEchoOutput, 'resolveEcho');
    },
  });
}
