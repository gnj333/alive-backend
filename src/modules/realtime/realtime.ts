import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';

import type { Database } from '../../db/client.js';
import { statuses } from '../../db/schema.js';
import { authenticateAccessToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { statusVisibleTo } from '../statuses/status.repository.js';
import { listVisibleLocationUserIds } from '../location/location.repository.js';
import { findSafeWalk } from '../safety/safe-walk.repository.js';
import { findSos } from '../safety/sos.repository.js';

export type Realtime = {
  audience(statusId: string): Promise<string[]>;
  publish(event: 'status:new' | 'status:updated' | 'status:deleted' | 'reaction:changed' | 'comment:new' | 'comment:deleted', statusId: string, recipients?: string[]): Promise<void>;
  locationAudience(userId: string): Promise<string[]>;
  locationUpdated(userId: string, recipients?: string[]): Promise<void>;
  safeWalkChanged(sessionId: string, observers: string[]): Promise<void>;
  sosChanged(eventId: string, recipients: string[]): Promise<void>;
};

export function registerRealtime(app: FastifyInstance, db: Database, auth: AuthTokenConfig, origin: string): Realtime {
  const io = new Server(app.server, {
    cors: { origin: origin === '*' ? '*' : origin.split(',').map((value) => value.trim()) },
  });
  io.use(async (socket, next) => {
    try {
      const token: unknown = socket.handshake.auth.token;
      if (typeof token !== 'string') throw new Error('Missing access token');
      socket.data.userId = await authenticateAccessToken(db, token, auth);
      socket.data.token = token;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });
  io.on('connection', (socket) => {
    const userId: unknown = socket.data.userId;
    if (typeof userId === 'string') socket.join(`user:${userId}`);
  });
  app.addHook('onClose', async () => { await new Promise<void>((resolve) => io.close(() => resolve())); });

  const activeUsers = async (): Promise<Set<string>> => {
    const connected = new Set<string>();
    for (const socket of io.sockets.sockets.values()) {
      const token: unknown = socket.data.token;
      const userId: unknown = socket.data.userId;
      try {
        if (typeof token !== 'string' || typeof userId !== 'string') throw new Error('Invalid socket session');
        await authenticateAccessToken(db, token, auth);
        connected.add(userId);
      } catch { socket.disconnect(true); }
    }
    return connected;
  };
  const audience = async (statusId: string): Promise<string[]> => {
    const connected = await activeUsers();
    if (!connected.size) return [];
    const visible: string[] = [];
    for (const userId of connected) {
      const [row] = await db.select({ id: statuses.id }).from(statuses)
        .where(and(eq(statuses.id, statusId), statusVisibleTo(userId))).limit(1);
      if (row) visible.push(userId);
    }
    return visible;
  };
  return {
    audience,
    async sosChanged(eventId, recipients) {
      try {
        const active = await activeUsers();
        for (const viewerId of recipients) {
          if (active.has(viewerId) && await findSos(db, viewerId, eventId)) {
            io.to(`user:${viewerId}`).emit('sos:changed', { eventId });
          }
        }
      } catch (error) { app.log.error({ err: error, eventId }, 'SOS delivery failed'); }
    },
    async safeWalkChanged(sessionId, observers) {
      try {
        const active = await activeUsers();
        for (const viewerId of observers) {
          if (active.has(viewerId) && await findSafeWalk(db, viewerId, sessionId)) {
            io.to(`user:${viewerId}`).emit('safe-walk:changed', { sessionId });
          }
        }
      } catch (error) { app.log.error({ err: error, sessionId }, 'Safe Walk delivery failed'); }
    },
    async locationAudience(userId) {
      const connected = await activeUsers();
      const viewers: string[] = [];
      for (const viewerId of connected) {
        if (viewerId === userId) continue;
        const ids = await listVisibleLocationUserIds(db, viewerId);
        if (ids.includes(userId)) viewers.push(viewerId);
      }
      return viewers;
    },
    async locationUpdated(userId, recipients) {
      try {
        const users = recipients ?? await this.locationAudience(userId);
        const active = await activeUsers();
        for (const viewerId of users) if (active.has(viewerId)) io.to(`user:${viewerId}`).emit('location:updated', { userId });
      } catch (error) {
        app.log.error({ err: error, userId }, 'Location delivery failed');
      }
    },
    async publish(event, statusId, recipients) {
      try {
        const users = recipients ?? await audience(statusId);
        const active = await activeUsers();
        for (const userId of users) if (active.has(userId)) io.to(`user:${userId}`).emit(event, { statusId });
      } catch (error) {
        app.log.error({ err: error, event, statusId }, 'Realtime delivery failed');
      }
    },
  };
}
