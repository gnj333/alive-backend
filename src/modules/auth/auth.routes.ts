import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { bearerToken } from './auth.guard.js';
import {
  authResponseSchema,
  authUserSchema,
  errorResponseSchema,
  loginBodySchema,
  logoutResponseSchema,
  refreshBodySchema,
  registerBodySchema,
  tokenPairSchema,
} from './auth.schema.js';
import {
  getAuthenticatedUser,
  loginUser,
  logoutSession,
  refreshSession,
  registerUser,
} from './auth.service.js';
import type { AuthTokenConfig } from './auth.types.js';

export async function registerAuthRoutes(
  app: FastifyInstance,
  db: Database,
  config: AuthTokenConfig,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    '/auth/register',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Register a user',
        description: 'Creates a user and an authenticated session. Authentication is not required.',
        body: registerBodySchema,
        response: { 201: authResponseSchema, 400: errorResponseSchema, 409: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const result = await registerUser(db, request.body, config);
      return reply.code(201).send(result);
    },
  );

  typedApp.post(
    '/auth/login',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Log in',
        description: 'Authenticates with login and password. Authentication is not required.',
        body: loginBodySchema,
        response: { 200: authResponseSchema, 400: errorResponseSchema, 401: errorResponseSchema },
      },
    },
    async (request) => loginUser(db, request.body, config),
  );

  typedApp.post(
    '/auth/refresh',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Refresh a session',
        description: 'Rotates a valid refresh token. Authentication is not required.',
        body: refreshBodySchema,
        response: { 200: tokenPairSchema, 400: errorResponseSchema, 401: errorResponseSchema },
      },
    },
    async (request) => refreshSession(db, request.body.refreshToken, config),
  );

  typedApp.post(
    '/auth/logout',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Log out',
        description: 'Revokes the session represented by a refresh token. Authentication is not required.',
        body: refreshBodySchema,
        response: { 200: logoutResponseSchema, 400: errorResponseSchema, 401: errorResponseSchema },
      },
    },
    async (request) => {
      await logoutSession(db, request.body.refreshToken, config);
      return { success: true as const };
    },
  );

  typedApp.get(
    '/auth/me',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Get the authenticated user',
        description: 'Returns the owner of the active access-token session. Bearer authentication is required.',
        security: [{ bearerAuth: [] }],
        response: { 200: authUserSchema, 401: errorResponseSchema },
      },
    },
    async (request) =>
      getAuthenticatedUser(db, bearerToken(request.headers.authorization), config),
  );
}
