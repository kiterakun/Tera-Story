import mongoose from 'mongoose';

/**
 * Deterministic ObjectIds for the demo seed. Hardcoded ids make the whole seed
 * idempotent: every document is upserted by `_id`, so re-running never creates
 * duplicates and never touches real (non-demo) data.
 */

function id(hex: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(hex);
}

// --- Users ---
export const DEMO_USERS = {
  demo: id('000000000000000000000001'),
  alice: id('000000000000000000000002'),
  bob: id('000000000000000000000003'),
  carol: id('000000000000000000000004'),
  dave: id('000000000000000000000005'),
} as const;

/** Shared password for every demo account. */
export const DEMO_PASSWORD = 'Password123!';

// --- World / Playthrough / Arc (card references) ---
export const DEMO_WORLD = id('000000000000000000000101');
export const DEMO_PLAYTHROUGH = id('000000000000000000000102');
export const DEMO_ARC = id('000000000000000000000103');

// --- Story cards ---
export const DEMO_CARD_IDS: mongoose.Types.ObjectId[] = Array.from(
  { length: 12 },
  (_, i) => id((0x2000 + i + 1).toString(16).padStart(24, '0')),
);

// --- Chapters (one per card → distinct sceneId, satisfies unique index) ---
export const DEMO_CHAPTER_IDS: mongoose.Types.ObjectId[] = Array.from(
  { length: 12 },
  (_, i) => id((0x3000 + i + 1).toString(16).padStart(24, '0')),
);