import type { FastifyInstance } from 'fastify';

export async function registerOpenApiRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/openapi.json',
    {
      schema: {
        hide: true,
      },
    },
    async (_request, reply) => reply.send(app.swagger()),
  );
}
