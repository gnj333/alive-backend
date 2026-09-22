import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import type { MediaStorage } from '../media/media.storage.js';
import { avatarTooLarge, invalidAvatar } from './user.errors.js';
import {
  avatarUploadBodySchema,
  errorResponseSchema,
  updateProfileBodySchema,
  userParamsSchema,
  userProfileSchema,
} from './user.schema.js';
import { getUserProfile, updateUserProfile, uploadUserAvatar } from './user.service.js';

export async function registerUserRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
  storage: MediaStorage,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);

  typedApp.get('/users/me', {
    schema: {
      tags: ['Users'],
      summary: 'Get my profile',
      description: 'Returns the authenticated user profile. Bearer authentication is required.',
      security: [{ bearerAuth: [] }],
      response: { 200: userProfileSchema, 401: errorResponseSchema },
    },
  }, async (request) => getUserProfile(db, await authenticate(request.headers.authorization)));

  typedApp.patch('/users/me', {
    schema: {
      tags: ['Users'],
      summary: 'Update my profile',
      description: 'Updates provided profile fields. Use null to clear a field. Bearer authentication is required.',
      security: [{ bearerAuth: [] }],
      body: updateProfileBodySchema,
      response: { 200: userProfileSchema, 400: errorResponseSchema, 401: errorResponseSchema },
    },
  }, async (request) => updateUserProfile(db, await authenticate(request.headers.authorization), request.body));

  typedApp.get('/users/:id', {
    schema: {
      tags: ['Users'],
      summary: 'Get another user profile',
      description: 'Returns safe public profile and relationship fields. A block in either direction is reported as USER_NOT_FOUND. Bearer authentication is required.',
      security: [{ bearerAuth: [] }],
      params: userParamsSchema,
      response: { 200: userProfileSchema, 400: errorResponseSchema, 401: errorResponseSchema, 404: errorResponseSchema },
    },
  }, async (request) => {
    const actorId = await authenticate(request.headers.authorization);
    return getUserProfile(db, request.params.id, actorId);
  });

  typedApp.post('/users/me/avatar', {
    validatorCompiler: () => () => ({ value: undefined }),
    schema: {
      tags: ['Users'],
      summary: 'Upload my avatar',
      description: 'Uploads one JPEG, PNG or WebP image up to 5 MB. Bearer authentication is required.',
      security: [{ bearerAuth: [] }],
      consumes: ['multipart/form-data'],
      body: avatarUploadBodySchema,
      response: { 200: userProfileSchema, 400: errorResponseSchema, 401: errorResponseSchema, 413: errorResponseSchema },
    },
  }, async (request) => {
    const userId = await authenticate(request.headers.authorization);
    const file = await request.file();
    if (!file) {
      throw invalidAvatar();
    }
    try {
      return await uploadUserAvatar({
        db,
        storage,
        userId,
        contentType: file.mimetype,
        body: await file.toBuffer(),
      });
    } catch (error) {
      if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
        throw avatarTooLarge();
      }
      throw error;
    }
  });
}
