import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { errorResponseSchema, heartbeatInputSchema, heartbeatParamsSchema, heartbeatSchema } from './heartbeat.schema.js';
import { getHeartbeat, updateHeartbeat } from './heartbeat.service.js';

export async function registerHeartbeatRoutes(app: FastifyInstance, db: Database, auth: AuthTokenConfig): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const actor = (authorization: string | undefined) => authenticateAccessToken(db, bearerToken(authorization), auth);
  const secured = { tags: ['Heartbeat'], security: [{ bearerAuth: [] }] };
  typed.put('/heartbeat', { schema: {
    ...secured, summary: 'Record current activity and battery',
    description: 'Records server time for the authenticated user. Battery level is nullable when unavailable. Does not enable location sharing.',
    body: heartbeatInputSchema,
    response: { 200: heartbeatSchema, 400: errorResponseSchema, 401: errorResponseSchema },
  } }, async (request) => updateHeartbeat(db, await actor(request.headers.authorization), request.body.batteryLevel));

  typed.get('/users/:id/heartbeat', { schema: {
    ...secured, summary: 'Read permitted digital heartbeat',
    description: 'Activity/state, location timestamp and battery are independently filtered by showActivity, showLocation and showBattery; no grant returns 404.',
    params: heartbeatParamsSchema,
    response: { 200: heartbeatSchema, 400: errorResponseSchema, 401: errorResponseSchema, 404: errorResponseSchema },
  } }, async (request, reply) => {
    const result = await getHeartbeat(db, await actor(request.headers.authorization), request.params.id);
    if (!result) return reply.code(404).send({ error: { code: 'HEARTBEAT_NOT_FOUND', message: 'Heartbeat not found' } });
    return result;
  });
}
