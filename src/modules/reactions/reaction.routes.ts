import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import type { Realtime } from '../realtime/realtime.js';
import { notifyStatusOwner, type PushNotifier } from '../notifications/notification.service.js';
import {
  errorResponseSchema,
  reactionListSchema,
  reactionSummarySchema,
  setReactionBodySchema,
  statusIdParamsSchema,
} from './reaction.schema.js';
import { getStatusReactions, removeStatusReaction, setStatusReaction } from './reaction.service.js';

export async function registerReactionRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
  realtime: Realtime,
  notify: PushNotifier,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);
  const commonSchema = {
    tags: ['Reactions'],
    security: [{ bearerAuth: [] }],
    params: statusIdParamsSchema,
  };
  const validationError = errorResponseSchema.describe('VALIDATION_ERROR');
  const unauthorizedError = errorResponseSchema.describe('UNAUTHORIZED');
  const notFoundError = errorResponseSchema.describe('STATUS_NOT_FOUND');

  typedApp.get('/statuses/:id/reactions', {
    schema: {
      ...commonSchema,
      summary: 'List reactions for a visible status',
      description: 'Returns every reaction, the total count, and the authenticated viewer reaction.',
      response: {
        200: reactionListSchema,
        400: validationError,
        401: unauthorizedError,
        404: notFoundError,
      },
    },
  }, async (request) => getStatusReactions({
    db,
    actorId: await authenticate(request.headers.authorization),
    statusId: request.params.id,
  }));

  typedApp.put('/statuses/:id/reaction', {
    schema: {
      ...commonSchema,
      summary: 'Set the current user reaction',
      description: 'Creates a reaction or atomically replaces the current user previous reaction.',
      body: setReactionBodySchema,
      response: {
        200: reactionSummarySchema,
        400: validationError,
        401: unauthorizedError,
        404: notFoundError,
      },
    },
  }, async (request) => {
    const actorId = await authenticate(request.headers.authorization);
    const result = await setStatusReaction({ db, actorId, statusId: request.params.id, input: request.body });
    await realtime.publish('reaction:changed', result.statusId);
    await notifyStatusOwner(db, notify, actorId, result.statusId, 'reaction');
    return result;
  });

  typedApp.delete('/statuses/:id/reaction', {
    schema: {
      ...commonSchema,
      summary: 'Remove the current user reaction',
      description: 'Idempotently removes the authenticated user reaction from a visible status.',
      response: {
        200: reactionSummarySchema,
        400: validationError,
        401: unauthorizedError,
        404: notFoundError,
      },
    },
  }, async (request) => {
    const result = await removeStatusReaction({ db, actorId: await authenticate(request.headers.authorization), statusId: request.params.id });
    await realtime.publish('reaction:changed', result.statusId);
    return result;
  });
}
