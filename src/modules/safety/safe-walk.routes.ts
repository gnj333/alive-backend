import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { getPushActorName } from '../notifications/notification.repository.js';
import type { PushNotifier } from '../notifications/notification.service.js';
import type { Realtime } from '../realtime/realtime.js';
import { findSafeWalk, getObserverIds } from './safe-walk.repository.js';
import { errorResponseSchema, safeWalkListSchema, safeWalkParamsSchema, safeWalkSchema, startSafeWalkSchema } from './safe-walk.schema.js';
import { finishSafeWalk, getSafeWalk, getSafeWalks, startSafeWalk } from './safe-walk.service.js';

export async function registerSafeWalkRoutes(app: FastifyInstance, db: Database, auth: AuthTokenConfig, realtime: Realtime, notify: PushNotifier): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const actor = (header: string | undefined) => authenticateAccessToken(db, bearerToken(header), auth);
  const secured = { tags: ['Safe Walk'], security: [{ bearerAuth: [] }] };
  const errors = { 400: errorResponseSchema.describe('VALIDATION_ERROR'), 401: errorResponseSchema.describe('UNAUTHORIZED') };
  const missing = errorResponseSchema.describe('SAFE_WALK_NOT_FOUND');

  typed.post('/safe-walks', { schema: { ...secured, summary: 'Start Safe Walk',
    description: 'Requires existing location sharing and 1–20 unique friends who currently have showLocation. Only one active session per owner.',
    body: startSafeWalkSchema, response: { 201: safeWalkSchema, ...errors, 409: errorResponseSchema.describe('LOCATION_REQUIRED, INVALID_OBSERVERS or SAFE_WALK_ACTIVE') },
  } }, async (request, reply) => {
    const userId = await actor(request.headers.authorization);
    const walk = await startSafeWalk(db, userId, request.body.observerIds);
    await realtime.safeWalkChanged(walk.id, request.body.observerIds);
    const actorName = await getPushActorName(db, userId).catch(() => 'Друг');
    await Promise.all(request.body.observerIds.map(async (id) => {
      if (await findSafeWalk(db, id, walk.id)) await notify(id, { kind: 'safe-walk-started', actorName, sessionId: walk.id });
    }));
    return reply.code(201).send(walk);
  });

  typed.get('/safe-walks', { schema: { ...secured, summary: 'List Safe Walk sessions',
    description: 'Latest 30 own and observed sessions. Observers retain access to metadata only while friendship and absence of block persist; coordinates always require current location permission.',
    response: { 200: safeWalkListSchema, 401: errors[401] },
  } }, async (request) => getSafeWalks(db, await actor(request.headers.authorization)));

  typed.get('/safe-walks/:id', { schema: { ...secured, summary: 'Get Safe Walk session', params: safeWalkParamsSchema,
    description: 'Owner or selected current friend may read. Location follows current sharing and showLocation permission.',
    response: { 200: safeWalkSchema, ...errors, 404: missing },
  } }, async (request) => getSafeWalk(db, await actor(request.headers.authorization), request.params.id));

  typed.post('/safe-walks/:id/finish', { schema: { ...secured, summary: 'I arrived — finish my Safe Walk', params: safeWalkParamsSchema,
    description: 'Only the owner can finish an active session; observers receive a notification after persistence.',
    response: { 200: safeWalkSchema, ...errors, 404: missing, 409: errorResponseSchema.describe('SAFE_WALK_FINISHED') },
  } }, async (request) => {
    const userId = await actor(request.headers.authorization);
    const walk = await finishSafeWalk(db, userId, request.params.id);
    const observers = await getObserverIds(db, walk.id);
    await realtime.safeWalkChanged(walk.id, observers);
    const actorName = await getPushActorName(db, userId).catch(() => 'Друг');
    await Promise.all(observers.map(async (id) => {
      if (await findSafeWalk(db, id, walk.id)) await notify(id, { kind: 'safe-walk-finished', actorName, sessionId: walk.id });
    }));
    return walk;
  });
}
