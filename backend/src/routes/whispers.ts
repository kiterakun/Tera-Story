import { Router, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Playthrough, type IPlaythroughDocument } from '../models/Playthrough';
import { WhispersCache } from '../models/WhispersCache';
import { User } from '../models/User';
import { generateWhispers } from '../agents/supportAgent';
import { createUserProviderRegistry } from '../providers/registry';
import { UserSettings } from '../models/UserSettings';
import { Character } from '../models/Character';
import { Organization } from '../models/Organization';
import { Chapter } from '../models/Chapter';
import { MapNode } from '../models/MapNode';

const router = Router({ mergeParams: true });

// --- Helpers ---

async function verifyOwnership(
  playthroughId: string,
  userId: string,
  res: Response
): Promise<IPlaythroughDocument | null> {
  const playthrough = await Playthrough.findById(playthroughId);
  if (!playthrough) {
    res.status(404).json({ status: 'error', message: 'Playthrough not found' });
    return null;
  }
  if (playthrough.userId.toString() !== userId) {
    res.status(403).json({ status: 'error', message: 'Access denied' });
    return null;
  }
  return playthrough;
}

// --- Routes ---

// GET /api/playthroughs/:playthroughId/whispers
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { playthroughId } = req.params;
    const forceRegenerate = req.query.forceRegenerate === 'true';

    const playthrough = await verifyOwnership(playthroughId as string, userId, res);
    if (!playthrough) return;

    const now = new Date();
    const hoursSinceActive =
      (now.getTime() - (playthrough.lastActiveAt?.getTime() ?? now.getTime())) /
      (1000 * 60 * 60);

    // Unviewed cached whispers are always delivered first — an activity ping
    // (e.g. opening the reader) must not hide a batch the user never saw.
    if (!forceRegenerate) {
      const cached = await WhispersCache.findOne({ playthroughId }).lean();
      if (cached && cached.expiresAt > now && !cached.viewedAt) {
        res.json({
          status: 'success',
          data: {
            playthroughId,
            whispers: cached.whispers,
            daysAway: Math.floor(hoursSinceActive / 24),
            generatedAt: cached.generatedAt,
            hasNew: true,
          },
        });
        return;
      }
    }

    // No NEW whispers needed if active within 24 hours unless forced.
    if (hoursSinceActive < 24 && !forceRegenerate) {
      res.json({
        status: 'success',
        data: {
          playthroughId,
          whispers: [],
          daysAway: 0,
          hasNew: false,
        },
        message: 'User was active recently, no whispers needed',
      });
      return;
    }

    const daysAway = Math.floor(hoursSinceActive / 24);

    try {
      // Generate whispers via supportAgent
      const settings = await UserSettings.findOne({ userId }).lean();
      if (!settings?.aiSettings) {
        // No AI settings configured — return empty
        res.json({
          status: 'success',
          data: {
            playthroughId,
            whispers: [],
            daysAway,
            hasNew: false,
          },
          message: 'AI settings not configured',
        });
        return;
      }

      const registry = createUserProviderRegistry(settings.aiSettings);
      const supportHandle = registry.getSupportModel();

      // Build a grounded context: real characters/organizations, where the
      // story currently is, and the tail of the latest chapter — the prompt
      // demands consistency with the story, which an empty context cannot give.
      const [characters, organizations, latestChapter] = await Promise.all([
        Character.find({ playthroughId }).select('name role status').lean(),
        Organization.find({ playthroughId }).select('name type').lean(),
        Chapter.findOne({ playthroughId, status: 'completed' })
          .sort({ chapterIndex: -1 })
          .select('content chapterIndex')
          .lean(),
      ]);
      const currentNode = playthrough.currentNodeId
        ? await MapNode.findById(playthrough.currentNodeId).select('name tierType').lean()
        : null;
      const validEntityIds = new Set<string>([
        ...characters.map((c) => c._id.toString()),
        ...organizations.map((o) => o._id.toString()),
      ]);

      const playthroughContext = JSON.stringify({
        name: playthrough.name,
        status: playthrough.status,
        currentArcIndex: playthrough.currentArcIndex,
        lastActiveAt: playthrough.lastActiveAt,
        currentLocation: currentNode ? `${currentNode.name} (${currentNode.tierType})` : null,
        characters: characters.map((c) => ({ id: c._id.toString(), name: c.name, role: c.role, status: c.status })),
        organizations: organizations.map((o) => ({ id: o._id.toString(), name: o.name, type: o.type })),
        latestChapterIndex: latestChapter?.chapterIndex ?? null,
        latestChapterExcerpt: latestChapter?.content?.slice(-800) ?? null,
      });

      const whisperResult = await generateWhispers(
        playthroughContext,
        daysAway,
        supportHandle.model,
        settings.language ?? 'en',
        supportHandle.providerOptions
      );

      // The LLM sometimes returns a slug (e.g. "gieng_can_dau_lang") for
      // relatedEntityId instead of a 24-char hex ObjectId. The schema casts
      // this field to ObjectId, so a slug throws a CastError that aborts the
      // whole cache write. Drop the field when it is not a valid ObjectId —
      // the whisper content is still useful without the relation.
      // Drop relatedEntityId values that are slugs OR well-formed hex ids of
      // entities that do not exist in this playthrough — only real entities
      // may be linked (the prompt is given their ids above).
      const objectIdPattern = /^[a-fA-F0-9]{24}$/;
      const sanitizedWhispers = whisperResult.whispers.map((whisper) => {
        if (
          whisper.relatedEntityId &&
          (!objectIdPattern.test(whisper.relatedEntityId) || !validEntityIds.has(whisper.relatedEntityId))
        ) {
          // Drop the invalid relation; the content is still useful without it.
          const rest = { ...whisper };
          delete rest.relatedEntityId;
          return rest;
        }
        return whisper;
      });

      // Cache result (7-day TTL). viewedAt resets so the new batch counts as
      // unread (hasNew / mark-viewed / loremaster all key off it).
      await WhispersCache.findOneAndUpdate(
        { playthroughId },
        {
          playthroughId,
          userId,
          whispers: sanitizedWhispers,
          generatedAt: new Date(),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          viewedAt: null,
        },
        { upsert: true, returnDocument: 'after' }
      );

      res.json({
        status: 'success',
        data: {
          playthroughId,
          whispers: sanitizedWhispers,
          daysAway,
          generatedAt: new Date(),
          hasNew: true,
        },
      });
    } catch (genErr) {
      console.error('Generate whispers failed, returning needsGeneration:', genErr);
      res.json({
        status: 'success',
        data: {
          playthroughId,
          whispers: [],
          daysAway,
          hasNew: false,
          needsGeneration: true,
        },
        message: 'Whispers need AI generation — pending integration',
      });
    }
  } catch (err) {
    console.error('Get whispers error:', err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// POST /api/playthroughs/:playthroughId/whispers/mark-viewed
router.post('/mark-viewed', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { playthroughId } = req.params;

    const playthrough = await verifyOwnership(playthroughId as string, userId, res);
    if (!playthrough) return;

    // Atomically transition the cache from unviewed → viewed. Only the caller
    // whose conditional update matches (viewedAt was null/absent) actually
    // flips it, so concurrent mark-viewed calls cannot double-count. The
    // returned doc carries the whisper count to add.
    const newlyViewed = await WhispersCache.findOneAndUpdate(
      { playthroughId, viewedAt: null },
      { $set: { viewedAt: new Date() } },
      { returnDocument: 'after' }
    );

    // Update playthrough
    playthrough.lastWhispersViewedAt = new Date();
    await playthrough.save();

    // Count whispers read once per batch (drives loremaster) — only the winner
    // of the atomic transition above increments.
    if (newlyViewed) {
      try {
        await User.findByIdAndUpdate(userId, {
          $inc: { totalWhispersRead: newlyViewed.whispers.length },
        });
      } catch (uErr) {
        console.error('Failed to increment totalWhispersRead:', uErr);
      }
    }

    res.json({
      status: 'success',
      message: 'Whispers marked as viewed',
    });
  } catch (err) {
    console.error('Mark whispers viewed error:', err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

// POST /api/playthroughs/:playthroughId/activity
router.post('/activity', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { playthroughId } = req.params;

    const playthrough = await verifyOwnership(playthroughId as string, userId, res);
    if (!playthrough) return;

    playthrough.lastActiveAt = new Date();
    await playthrough.save();

    res.json({
      status: 'success',
      data: {
        lastActiveAt: playthrough.lastActiveAt,
      },
    });
  } catch (err) {
    console.error('Update activity error:', err);
    res.status(500).json({ status: 'error', message: 'Internal server error' });
  }
});

export default router;
