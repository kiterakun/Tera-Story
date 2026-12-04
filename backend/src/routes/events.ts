import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { addClient, addUserClient, emit, emitToUser, removeClient, removeUserClient } from '../services/sseManager';
import { verifyPlaythroughOwnership } from '../utils/ownership';

const router = Router();

/** Read the JWT from the httpOnly cookie (EventSource sends cookies for
 *  same-origin) or fall back to a query param for cross-origin clients. */
function readToken(req: Request): string | undefined {
  if (req.cookies?.token) return req.cookies.token;
  if (typeof req.query.token === 'string') return req.query.token;
  return undefined;
}

// /user must be registered BEFORE /:playthroughId — otherwise Express matches
// /user as a playthroughId="user" and the user-level handler is unreachable.
router.get('/user', (req: Request, res: Response): void => {
  const token = readToken(req);
  if (!token) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  let userId: string;
  try {
    // Tokens are signed with `id` (see auth.ts signToken), NOT `userId`.
    const decoded = jwt.verify(token, env.JWT_SECRET) as { id?: string };
    if (!decoded.id) {
      res.status(401).json({ error: 'Invalid token payload' });
      return;
    }
    userId = decoded.id;
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  addUserClient(userId, res);
  emitToUser(userId, 'connected', { userId, connectedAt: new Date().toISOString() });

  req.on('close', () => {
    removeUserClient(userId, res);
  });
});

router.get('/:playthroughId', (req: Request, res: Response): void => {
  const playthroughParam = req.params.playthroughId;
  const playthroughId = typeof playthroughParam === 'string' ? playthroughParam : undefined;

  const token = readToken(req);

  if (!playthroughId) {
    res.status(400).json({ error: 'Missing playthroughId' });
    return;
  }

  if (!token) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  let userId: string;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as { id?: string };
    if (!decoded.id) {
      res.status(401).json({ error: 'Invalid token payload' });
      return;
    }
    userId = decoded.id;
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  // Ownership: a valid JWT is not enough — the caller must own the playthrough
  // before being allowed to subscribe to its real-time event stream.
  void verifyPlaythroughOwnership(playthroughId, userId).then((ownership) => {
    if (!ownership.ok) {
      res.status(ownership.reason === 'not_found' ? 404 : 403).json({ error: ownership.reason === 'not_found' ? 'Playthrough not found' : 'Forbidden' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    addClient(playthroughId, res);
    emit(playthroughId, 'connected', { playthroughId, connectedAt: new Date().toISOString() });

    req.on('close', () => {
      removeClient(playthroughId, res);
    });
  }).catch((err: unknown) => {
    // A non-ObjectId playthroughId makes Playthrough.findById throw a
    // CastError. Without this catch the rejection is unhandled and (Node ≥15)
    // terminates the process — a remote DoS. Respond 400 and move on.
    if (!res.headersSent) {
      const isCast = err instanceof Error && err.name === 'CastError';
      res.status(isCast ? 400 : 500).json({ error: isCast ? 'Invalid playthrough id' : 'Failed to authorize event stream' });
    }
  });
});

export default router;