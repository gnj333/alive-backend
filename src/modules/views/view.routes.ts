import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import { errorResponseSchema } from '../auth/auth.schema.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { statusIdParamsSchema } from '../statuses/status.schema.js';
import { recordedViewSchema, statusViewsSchema } from './view.schema.js';
import { getStatusViews, recordStatusView } from './view.service.js';

export async function registerViewRoutes(app: FastifyInstance, db: Database, authConfig: AuthTokenConfig): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);
  const shared = {
    tags: ['Views'], security: [{ bearerAuth: [] }], params: statusIdParamsSchema,
  };
  const errors = {
    400: errorResponseSchema.describe('VALIDATION_ERROR'),
    401: errorResponseSchema.describe('UNAUTHORIZED'),
    404: errorResponseSchema.describe('STATUS_NOT_FOUND'),
  };

  typedApp.post('/statuses/:id/view', {
    schema: {
      ...shared,
      summary: 'Record a status detail view',
      description: 'Requires current status visibility. One historical view per non-owner user and status; repeated calls do not change the first timestamp.',
      response: { 200: recordedViewSchema, ...errors },
    },
  }, async (request) => recordStatusView({
    db, statusId: request.params.id, actorId: await authenticate(request.headers.authorization),
  }));

  typedApp.get('/statuses/:id/views', {
    schema: {
      ...shared,
      summary: 'List viewers of an owned status',
      description: 'Only the author can see viewers. Blocked users in either direction are excluded. Unknown or non-owned status returns STATUS_NOT_FOUND.',
      response: { 200: statusViewsSchema, ...errors },
    },
  }, async (request) => getStatusViews({
    db, statusId: request.params.id, actorId: await authenticate(request.headers.authorization),
  }));
}
