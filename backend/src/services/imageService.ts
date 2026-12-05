import { emitToUser } from "./sseManager";
import {
  generateImage,
  ImageJobDetails,
  WorldContext,
} from "../agents/imageAgent";
import { ImageTask } from "../models/ImageTask";
import { UserSettings } from "../models/UserSettings";
import { World } from "../models/World";
import { createUserProviderRegistry } from "../providers/registry";

type EntityType = "character" | "item" | "special-item" | "world" | "organization";

const MAX_RETRIES = 3;

// Single in-flight drainer guard: prevents multiple concurrent processQueue
// loops (from many queueImageGeneration calls) from piling up.
let draining = false;

// A completed job blocks a new auto-queue for the same entity for this long,
// so a burst of triggers (e.g. a re-render/retry storm) can't loop generations.
const DUPLICATE_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes

/**
 * Queue an image generation job. Non-blocking — returns immediately.
 * Prompt is built internally by imageAgent from entity details + world context.
 *
 * Dedupe: unless `force` is true (the manual Regenerate button), a new job is
 * skipped when one is already pending/processing for the entity, or one
 * completed within DUPLICATE_COOLDOWN_MS — preventing duplicate/looping
 * generations for the same entity.
 */
export function queueImageGeneration(
  entityDetails: ImageJobDetails,
  entityType: EntityType,
  entityId: string,
  worldId: string,
  userId: string,
  force = false,
): void {
  const guard = force
    ? Promise.resolve(false)
    : ImageTask.exists({
        entityType,
        entityId,
        $or: [
          { status: { $in: ["pending", "processing"] } },
          {
            status: "completed",
            updatedAt: { $gte: new Date(Date.now() - DUPLICATE_COOLDOWN_MS) },
          },
        ],
      }).then((existing) => Boolean(existing));

  guard
    .then((skip) => {
      if (skip) return;
      return ImageTask.create({
        entityDetails,
        entityType,
        entityId,
        worldId,
        userId,
        status: "pending",
      });
    })
    .then(() => processQueue())
    .catch((error: unknown) => {
      console.error("Image queue: failed to create task:", error);
    });
}

async function processQueue(): Promise<void> {
  // Only one drainer at a time; others return immediately. The loop below
  // drains all claimable jobs iteratively (no recursion / stack growth).
  if (draining) return;
  draining = true;
  try {
    for (;;) {
      const job = await claimNextPendingJob();
      if (!job) break;

      try {
        const settings = await UserSettings.findOne({ userId: job.userId });
        if (!settings) {
          throw new Error(`No settings found for user ${String(job.userId)}`);
        }

        const registry = createUserProviderRegistry(settings.aiSettings);
        const imageConfig = registry.getImageConfig();
        const worldContext = await buildWorldContext(job);

        await generateImage(
          job.entityDetails,
          job.entityType,
          job.entityId,
          worldContext,
          imageConfig,
        );

        await ImageTask.findByIdAndUpdate(job._id, {
          $set: { status: "completed" },
          $unset: { error: "" },
        });
      } catch (error) {
        await handleJobFailure(
          job._id,
          job.retryCount,
          getErrorMessage(error),
          String(job.userId),
          job.entityType,
          job.entityId,
        );
      }
    }
  } finally {
    draining = false;
  }

  // A job may have been enqueued in the window between the final
  // claimNextPendingJob() returning null and `draining` flipping to false —
  // that enqueue saw draining=true and returned without starting a drainer.
  // Re-check and drain so no job is stranded as "pending".
  const leftover = await ImageTask.exists({
    status: "pending",
    $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: new Date() } }],
  });
  if (leftover) {
    return processQueue();
  }
}

async function claimNextPendingJob() {
  const now = new Date();
  // Reclaim jobs stuck in "processing" (e.g. the process crashed mid-job) so
  // they are not stranded forever. 10 minutes is well beyond a normal image
  // generation, so a live worker will not have its job stolen.
  const staleBefore = new Date(now.getTime() - 10 * 60 * 1000);

  return ImageTask.findOneAndUpdate(
    {
      $or: [
        { status: "pending", $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: now } }] },
        { status: "processing", updatedAt: { $lt: staleBefore } },
      ],
    },
    { $set: { status: "processing", updatedAt: now } },
    { sort: { createdAt: 1 }, returnDocument: "after" },
  );
}

async function buildWorldContext(job: {
  entityDetails: ImageJobDetails;
  entityType: EntityType;
  worldId: string;
}): Promise<WorldContext> {
  const world = await World.findById(job.worldId).lean();
  if (world) {
    return {
      name: world.name,
      description: world.description || "",
      genre: world.genre,
    };
  }

  if (job.entityType === "world") {
    return {
      name: job.entityDetails.name,
      description: job.entityDetails.description,
      genre: "custom",
    };
  }

  return {
    name: "Unknown World",
    description: "",
    genre: "custom",
  };
}

async function handleJobFailure(
  jobId: unknown,
  currentRetryCount: number,
  errorMessage: string,
  userId: string,
  entityType: string,
  entityId: string,
): Promise<void> {
  const nextRetryCount = currentRetryCount + 1;
  const timestamp = new Date().toISOString();

  // Idempotent guard: skip if another process already advanced this job
  const snapshot = await ImageTask.findById(jobId)
    .select("retryCount status")
    .lean();
  if (!snapshot || snapshot.retryCount > currentRetryCount) {
    return;
  }

  const basePayload = {
    entityType,
    entityId,
    error: errorMessage,
    retryCount: nextRetryCount,
    timestamp,
  };

  if (nextRetryCount < MAX_RETRIES) {
    const delayMs = Math.pow(2, currentRetryCount) * 1000;
    const nextRetryAt = new Date(Date.now() + delayMs);

    await ImageTask.findByIdAndUpdate(jobId, {
      $set: {
        status: "pending",
        error: errorMessage,
        retryCount: nextRetryCount,
        nextRetryAt,
      },
    });

    emitToUser(userId, "image:retry", {
      ...basePayload,
      nextRetryAt: nextRetryAt.toISOString(),
    });

    setTimeout(() => {
      processQueue().catch((error: unknown) => {
        console.error("Image queue retry error:", error);
      });
    }, delayMs);

    return;
  }

  await ImageTask.findByIdAndUpdate(jobId, {
    $set: {
      status: "failed",
      error: errorMessage,
      retryCount: nextRetryCount,
    },
  });

  emitToUser(userId, "image:failed", basePayload);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
