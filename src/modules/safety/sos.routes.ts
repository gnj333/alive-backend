import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { getPushActorName } from '../notifications/notification.repository.js';
import type { PushNotifier } from '../notifications/notification.service.js';
import type { Realtime } from '../realtime/realtime.js';
import { findSos } from './sos.repository.js';
import { closeSosSchema, errorResponseSchema, sosListSchema, sosParamsSchema, sosSchema } from './sos.schema.js';
import { finishSos, getSos, getSosList, sendSos } from './sos.service.js';

export async function registerSosRoutes(app: FastifyInstance, db: Database, auth: AuthTokenConfig, realtime: Realtime, notify: PushNotifier): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const actor = (header: string | undefined) => authenticateAccessToken(db, bearerToken(header), auth);
  const secured = { tags: ['SOS'], security: [{ bearerAuth: [] }] };
  const errors = { 400: errorResponseSchema.describe('VALIDATION_ERROR'), 401: errorResponseSchema.describe('UNAUTHORIZED') };
  const missing = errorResponseSchema.describe('SOS_NOT_FOUND');

  typed.post('/sos', { schema: { ...secured, summary: 'Send SOS to Family members',
    description: 'Explicit emergency action. Snapshots the last published location (if available) and current Family recipients; friendship and blocks are checked on reads and delivery.',
    response: { 201: sosSchema, 401: errors[401], 409: errorResponseSchema.describe('SOS_NO_RECIPIENTS') },
  } }, async (request, reply) => {
    const userId = await actor(request.headers.authorization);
    const { event, recipients } = await sendSos(db, userId);
    await realtime.sosChanged(event.id, recipients);
    const actorName = await getPushActorName(db, userId).catch(() => 'Близкий');
    await Promise.all(recipients.map(async (id) => {
      try {
        if (await findSos(db, id, event.id)) await notify(id, { kind: 'sos', actorName, eventId: event.id });
      } catch (error) { app.log.warn({ err: error, eventId: event.id }, 'Unable to prepare SOS push'); }
    }));
    return reply.code(201).send(event);
  });

  typed.get('/sos', { schema: { ...secured, summary: 'List recent SOS events',
    description: 'Latest 30 own and received events; revoked friendship or block hides received events.',
    response: { 200: sosListSchema, 401: errors[401] },
  } }, async (request) => getSosList(db, await actor(request.headers.authorization)));

  typed.get('/sos/:id', { schema: { ...secured, summary: 'Get SOS event', params: sosParamsSchema,
    description: 'Only the sender or an originally notified current friend without a block can see the saved location snapshot.',
    response: { 200: sosSchema, ...errors, 404: missing },
  } }, async (request) => getSos(db, await actor(request.headers.authorization), request.params.id));

  typed.patch('/sos/:id', { schema: { ...secured, summary: 'Resolve or cancel SOS', params: sosParamsSchema, body: closeSosSchema,
    description: 'Only the sender may close an active event; recipients are notified of the state change.',
    response: { 200: sosSchema, ...errors, 404: missing, 409: errorResponseSchema.describe('SOS_CLOSED') },
  } }, async (request) => {
    const userId = await actor(request.headers.authorization);
    const { event, recipients } = await finishSos(db, userId, request.params.id, request.body.state);
    await realtime.sosChanged(event.id, recipients);
    return event;
  });
}
