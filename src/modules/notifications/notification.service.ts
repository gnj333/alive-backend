import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';

import type { Database } from '../../db/client.js';
import { getPushActorName, getStatusOwnerId, listActivePushTokens, removeInvalidPushTokens } from './notification.repository.js';

const expoResponseSchema = z.object({
  data: z.array(z.union([
    z.object({ status: z.literal('ok'), id: z.string().optional() }),
    z.object({ status: z.literal('error'), message: z.string().optional(), details: z.object({ error: z.string().optional() }).optional() }),
  ])),
});

export type PushEvent =
  | { kind: 'friend-request'; actorName: string; requestId: string }
  | { kind: 'request-accepted'; actorName: string; actorId: string }
  | { kind: 'reaction'; actorName: string; statusId: string }
  | { kind: 'comment'; actorName: string; statusId: string }
  | { kind: 'safe-walk-started'; actorName: string; sessionId: string }
  | { kind: 'safe-walk-finished'; actorName: string; sessionId: string }
  | { kind: 'sos'; actorName: string; eventId: string };

function content(event: PushEvent): { title: string; body: string; data: Record<string, string> } {
  switch (event.kind) {
    case 'friend-request': return { title: 'Новая заявка в друзья', body: `${event.actorName} хочет добавить вас в друзья`, data: { kind: event.kind, requestId: event.requestId } };
    case 'request-accepted': return { title: 'Заявка принята', body: `${event.actorName} теперь ваш друг`, data: { kind: event.kind, actorId: event.actorId } };
    case 'reaction': return { title: 'Реакция на статус', body: `${event.actorName} отреагировал(а) на ваш статус`, data: { kind: event.kind, statusId: event.statusId } };
    case 'comment': return { title: 'Новый комментарий', body: `${event.actorName} прокомментировал(а) ваш статус`, data: { kind: event.kind, statusId: event.statusId } };
    case 'safe-walk-started': return { title: 'Прогулка началась', body: `${event.actorName} начал(а) Safe Walk`, data: { kind: event.kind, sessionId: event.sessionId } };
    case 'safe-walk-finished': return { title: 'Прогулка завершена', body: `${event.actorName} завершил(а) Safe Walk`, data: { kind: event.kind, sessionId: event.sessionId } };
    case 'sos': return { title: 'SOS', body: `${event.actorName} просит о помощи`, data: { kind: event.kind, eventId: event.eventId } };
  }
}

export function createPushNotifier(db: Database, log: FastifyBaseLogger) {
  return async (recipientId: string, event: PushEvent): Promise<void> => {
    try {
      const tokens = await listActivePushTokens(db, recipientId);
      const message = content(event);
      for (let i = 0; i < tokens.length; i += 100) {
        const batch = tokens.slice(i, i + 100);
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(batch.map((to) => ({ to, sound: 'default', ...message, data: { ...message.data, recipientId } }))),
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error(`Expo push service returned ${response.status}`);
        const parsed = expoResponseSchema.parse(await response.json());
        const invalid = parsed.data.flatMap((ticket, index) => {
          const token = batch[index];
          return token && ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? [token] : [];
        });
        await removeInvalidPushTokens(db, invalid);
        for (const ticket of parsed.data) {
          if (ticket.status === 'error' && ticket.details?.error !== 'DeviceNotRegistered') log.warn({ reason: ticket.details?.error ?? 'unknown' }, 'Expo push rejected a notification');
        }
      }
    } catch (error) {
      log.warn({ error }, 'Unable to send push notification');
    }
  };
}

export type PushNotifier = ReturnType<typeof createPushNotifier>;

export async function notifyStatusOwner(db: Database, notify: PushNotifier, actorId: string, statusId: string, kind: 'reaction' | 'comment'): Promise<void> {
  try {
    const ownerId = await getStatusOwnerId(db, statusId);
    if (ownerId && ownerId !== actorId) {
      await notify(ownerId, { kind, actorName: await getPushActorName(db, actorId), statusId });
    }
  } catch {
    // The persisted reaction/comment must succeed even when notification preparation fails.
  }
}

export async function notifyFriendAction(db: Database, notify: PushNotifier, recipientId: string, actorId: string, event: { kind: 'friend-request'; requestId: string } | { kind: 'request-accepted' }): Promise<void> {
  try {
    const actorName = await getPushActorName(db, actorId);
    await notify(recipientId, event.kind === 'friend-request'
      ? { kind: event.kind, requestId: event.requestId, actorName }
      : { kind: event.kind, actorId, actorName });
  } catch {
    // The friend mutation remains authoritative if a push cannot be prepared.
  }
}
