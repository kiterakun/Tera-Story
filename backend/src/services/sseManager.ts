import { Response } from 'express';

const clients = new Map<string, Set<Response>>();
const userClients = new Map<string, Set<Response>>();

// Heartbeat interval: send a comment line every 25s to keep connections alive
const HEARTBEAT_MS = 25_000;
const heartbeatIntervals = new Map<Response, ReturnType<typeof setInterval>>();

function startHeartbeat(res: Response): void {
  if (heartbeatIntervals.has(res)) return;
  const interval = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      // Connection likely closed; the close handler will clean up
    }
  }, HEARTBEAT_MS);
  heartbeatIntervals.set(res, interval);
}

function stopHeartbeat(res: Response): void {
  const interval = heartbeatIntervals.get(res);
  if (interval) {
    clearInterval(interval);
    heartbeatIntervals.delete(res);
  }
}

export function addClient(playthroughId: string, res: Response): void {
  const playthroughClients = clients.get(playthroughId) ?? new Set<Response>();
  playthroughClients.add(res);
  clients.set(playthroughId, playthroughClients);
  startHeartbeat(res);

  res.on('close', () => {
    stopHeartbeat(res);
    removeClient(playthroughId, res);
  });
}

export function removeClient(playthroughId: string, res: Response): void {
  const playthroughClients = clients.get(playthroughId);
  if (!playthroughClients) return;

  playthroughClients.delete(res);
  stopHeartbeat(res);

  if (playthroughClients.size === 0) {
    clients.delete(playthroughId);
  }
}

export function emit(playthroughId: string, event: string, data: object): void {
  const playthroughClients = clients.get(playthroughId);
  if (!playthroughClients) return;

  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const res of playthroughClients) {
    try {
      res.write(payload);
    } catch {
      removeClient(playthroughId, res);
    }
  }
}

export function addUserClient(userId: string, res: Response): void {
  const userSet = userClients.get(userId) ?? new Set<Response>();
  userSet.add(res);
  userClients.set(userId, userSet);
  startHeartbeat(res);

  res.on('close', () => {
    stopHeartbeat(res);
    removeUserClient(userId, res);
  });
}

export function removeUserClient(userId: string, res: Response): void {
  const userSet = userClients.get(userId);
  if (!userSet) return;

  userSet.delete(res);
  stopHeartbeat(res);

  if (userSet.size === 0) {
    userClients.delete(userId);
  }
}

export function emitToUser(userId: string, event: string, data: object): void {
  const userSet = userClients.get(userId);
  if (!userSet) return;

  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const res of userSet) {
    try {
      res.write(payload);
    } catch {
      removeUserClient(userId, res);
    }
  }
}