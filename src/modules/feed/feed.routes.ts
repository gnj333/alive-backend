import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { errorResponseSchema, feedQuerySchema, feedResponseSchema } from './feed.schema.js';
import { getFeed } from './feed.service.js';

export async function registerFeedRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get('/feed', {
    schema: {
      tags: ['Feed'],
      summary: 'List visible statuses in the feed',
      description: 'Returns the current user statuses and friend statuses shared through current showStatus-enabled groups, newest first.',
      security: [{ bearerAuth: [] }],
      querystring: feedQuerySchema,
      response: {
        200: feedResponseSchema,
        400: errorResponseSchema.describe('VALIDATION_ERROR'),
        401: errorResponseSchema.describe('UNAUTHORIZED'),
      },
    },
  }, async (request) => getFeed(
    db,
    await authenticateAccessToken(db, bearerToken(request.headers.authorization), authConfig),
    request.query,
  ));
}
