import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import type { Realtime } from '../realtime/realtime.js';
import { notifyStatusOwner, type PushNotifier } from '../notifications/notification.service.js';
import {
  commentListSchema,
  commentSummarySchema,
  createCommentBodySchema,
  createdCommentSchema,
  deleteCommentParamsSchema,
  errorResponseSchema,
  statusIdParamsSchema,
} from './comment.schema.js';
import { createStatusComment, getStatusComments, removeStatusComment } from './comment.service.js';

export async function registerCommentRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
  realtime: Realtime,
  notify: PushNotifier,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);
  const validationError = errorResponseSchema.describe('VALIDATION_ERROR');
  const unauthorizedError = errorResponseSchema.describe('UNAUTHORIZED');
  const statusNotFoundError = errorResponseSchema.describe('STATUS_NOT_FOUND');

  typedApp.get('/statuses/:id/comments', {
    schema: {
      tags: ['Comments'],
      security: [{ bearerAuth: [] }],
      summary: 'List comments for a visible status',
      description: 'Returns comments in chronological order and the viewer-visible total count.',
      params: statusIdParamsSchema,
      response: {
        200: commentListSchema,
        400: validationError,
        401: unauthorizedError,
        404: statusNotFoundError,
      },
    },
  }, async (request) => getStatusComments({
    db,
    actorId: await authenticate(request.headers.authorization),
    statusId: request.params.id,
  }));

  typedApp.post('/statuses/:id/comments', {
    schema: {
      tags: ['Comments'],
      security: [{ bearerAuth: [] }],
      summary: 'Add a comment to a visible status',
      description: 'Creates a trimmed comment authored by the authenticated user.',
      params: statusIdParamsSchema,
      body: createCommentBodySchema,
      response: {
        201: createdCommentSchema,
        400: validationError,
        401: unauthorizedError,
        404: statusNotFoundError,
      },
    },
  }, async (request, reply) => {
    const actorId = await authenticate(request.headers.authorization);
    const result = await createStatusComment({ db, actorId, statusId: request.params.id, input: request.body });
    await realtime.publish('comment:new', result.statusId);
    await notifyStatusOwner(db, notify, actorId, result.statusId, 'comment');
    return reply.code(201).send(result);
  });

  typedApp.delete('/statuses/:statusId/comments/:commentId', {
    schema: {
      tags: ['Comments'],
      security: [{ bearerAuth: [] }],
      summary: 'Delete the current user comment',
      description: 'Deletes a comment only when it belongs to the authenticated user and status.',
      params: deleteCommentParamsSchema,
      response: {
        200: commentSummarySchema,
        400: validationError,
        401: unauthorizedError,
        404: errorResponseSchema.describe('STATUS_NOT_FOUND or COMMENT_NOT_FOUND'),
      },
    },
  }, async (request) => {
    const result = await removeStatusComment({ db, actorId: await authenticate(request.headers.authorization), statusId: request.params.statusId, commentId: request.params.commentId });
    await realtime.publish('comment:deleted', result.statusId);
    return result;
  });
}
