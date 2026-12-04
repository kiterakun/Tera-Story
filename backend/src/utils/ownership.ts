import mongoose from 'mongoose';

/**
 * Safe Playthrough model access. Some standalone routers are mounted before
 * the Playthrough model is registered; this returns the registered model when
 * present, or a minimal strict:false stub so ownership queries never crash.
 */
export function getPlaythroughModel() {
  return (
    mongoose.models['Playthrough'] ||
    mongoose.model('Playthrough', new mongoose.Schema({}, { strict: false }))
  );
}

/**
 * Verify that a playthrough exists and belongs to the given user.
 * Returns a discriminated result so callers can map to 404/403 without
 * leaking existence of other users' resources.
 */
export async function verifyPlaythroughOwnership(
  playthroughId: string | string[] | undefined,
  userId: string
): Promise<{ ok: true } | { ok: false; reason: 'not_found' | 'forbidden' }> {
  if (!playthroughId || typeof playthroughId !== 'string' || !userId) return { ok: false, reason: 'forbidden' };
  const Playthrough = getPlaythroughModel();
  const playthrough = await Playthrough.findById(playthroughId).select('_id userId').lean();
  if (!playthrough) return { ok: false, reason: 'not_found' };
  const ownerId = (playthrough as Record<string, unknown>).userId;
  if (ownerId?.toString() !== userId) return { ok: false, reason: 'forbidden' };
  return { ok: true };
}