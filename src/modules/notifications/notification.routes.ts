import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateSession, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { registerPushToken, unregisterPushToken } from './notification.repository.js';
import { errorResponseSchema, pushTokenSchema, successSchema } from './notification.schema.js';

export async function registerNotificationRoutes(app: FastifyInstance, db: Database, config: AuthTokenConfig): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const common = {
    tags: ['Notifications'], security: [{ bearerAuth: [] }], body: pushTokenSchema,
    response: { 200: successSchema, 400: errorResponseSchema.describe('VALIDATION_ERROR'), 401: errorResponseSchema.describe('UNAUTHORIZED') },
  };
  typed.put('/push-tokens', { schema: {
    ...common, summary: 'Register an Expo device push token',
    description: 'Associates a device token with the authenticated session. Re-registering transfers this device to the current session.',
  } }, async (request) => {
    const { userId, sessionId } = await authenticateSession(db, bearerToken(request.headers.authorization), config);
    await registerPushToken(db, userId, sessionId, request.body.token);
    return { success: true as const };
  });
  typed.delete('/push-tokens', { schema: {
    ...common, summary: 'Unregister this session device push token',
    description: 'Idempotently removes only a token owned by the authenticated session.',
  } }, async (request) => {
    const { userId, sessionId } = await authenticateSession(db, bearerToken(request.headers.authorization), config);
    await unregisterPushToken(db, userId, sessionId, request.body.token);
    return { success: true as const };
  });
}
