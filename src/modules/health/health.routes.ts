import type { FastifyInstance } from 'fastify';

import type { DatabaseConnection } from '../../db/client.js';
import { verifyDatabaseConnection } from '../../db/client.js';
import { healthResponseSchema } from './health.schema.js';

export async function registerHealthRoutes(
  app: FastifyInstance,
  connection: DatabaseConnection,
): Promise<void> {
  app.get(
    '/health',
    {
      schema: {
        tags: ['System'],
        summary: 'Check API readiness',
        description: 'Returns API and PostgreSQL readiness state. Authentication is not required.',
        response: {
          200: healthResponseSchema,
          503: healthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      try {
        await verifyDatabaseConnection(connection);
        return { status: 'ok' as const, database: 'connected' as const };
      } catch {
        return reply.code(503).send({
          status: 'degraded',
          database: 'disconnected',
        });
      }
    },
  );
}
