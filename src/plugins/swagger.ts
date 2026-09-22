import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';

export async function registerSwagger(app: FastifyInstance, port: number): Promise<void> {
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Pulse API',
        description: 'HTTP API for the Pulse / Alive mobile application.',
        version: '0.1.0',
      },
      servers: [{ url: `http://localhost:${port}`, description: 'Local development' }],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Access token returned by the auth endpoints.',
          },
        },
      },
    },
    transform: jsonSchemaTransform,
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
  });
}
