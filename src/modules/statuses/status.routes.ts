import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import type { MediaStorage } from '../media/media.storage.js';
import type { Realtime } from '../realtime/realtime.js';
import { invalidStatusImage, invalidStatusMetadata, statusImageTooLarge } from './status.errors.js';
import {
  createStatusBodySchema,
  createStatusMetadataSchema,
  errorResponseSchema,
  statusIdParamsSchema,
  statusImageResponseSchema,
  statusListSchema,
  statusSchema,
  successResponseSchema,
  updateStatusBodySchema,
  updateStatusMetadataSchema,
  userStatusesParamsSchema,
} from './status.schema.js';
import {
  createStatus,
  getStatus,
  getStatusImage,
  getUserStatuses,
  removeStatus,
  updateStatus,
} from './status.service.js';
import type { StatusImageInput } from './status.types.js';

async function parseMultipartStatus<T>(
  request: FastifyRequest,
  metadataSchema: z.ZodType<T>,
): Promise<{ metadata: T; image?: StatusImageInput }> {
  let metadataText: string | undefined;
  let image: StatusImageInput | undefined;

  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname !== 'image' || image) {
        throw invalidStatusImage();
      }
      image = { body: await part.toBuffer(), contentType: part.mimetype };
      continue;
    }
    if (part.fieldname !== 'metadata' || metadataText !== undefined || typeof part.value !== 'string') {
      throw invalidStatusMetadata();
    }
    metadataText = part.value;
  }

  if (metadataText === undefined) {
    throw invalidStatusMetadata();
  }
  try {
    const parsedJson: unknown = JSON.parse(metadataText);
    const parsed = metadataSchema.safeParse(parsedJson);
    if (!parsed.success) {
      throw invalidStatusMetadata();
    }
    return { metadata: parsed.data, ...(image ? { image } : {}) };
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw invalidStatusMetadata();
    }
    throw error;
  }
}

export async function registerStatusRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
  storage: MediaStorage,
  realtime: Realtime,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);
  const secured = { security: [{ bearerAuth: [] }] };
  const validationError = errorResponseSchema.describe('VALIDATION_ERROR or invalid status input');
  const unauthorizedError = errorResponseSchema.describe('UNAUTHORIZED');
  const notFoundError = errorResponseSchema.describe('STATUS_NOT_FOUND');

  typedApp.post('/statuses', {
    validatorCompiler: () => () => ({ value: undefined }),
    schema: {
      tags: ['Statuses'],
      summary: 'Create a status',
      description: 'Accepts a metadata JSON string and an optional JPEG, PNG or WebP image up to 5 MB.',
      ...secured,
      consumes: ['multipart/form-data'],
      body: createStatusBodySchema,
      response: {
        201: statusSchema,
        400: validationError,
        401: unauthorizedError,
        413: errorResponseSchema.describe('STATUS_IMAGE_TOO_LARGE'),
      },
    },
  }, async (request, reply) => {
    const actorId = await authenticate(request.headers.authorization);
    try {
      const { metadata, image } = await parseMultipartStatus(request, createStatusMetadataSchema);
      const result = await createStatus({ db, storage, actorId, input: metadata, ...(image ? { image } : {}) });
      await realtime.publish('status:new', result.id);
      return reply.code(201).send(result);
    } catch (error) {
      if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
        throw statusImageTooLarge();
      }
      throw error;
    }
  });

  typedApp.get('/statuses/:id', {
    schema: {
      tags: ['Statuses'],
      summary: 'Get a visible status',
      description: 'Returns an owned status or one shared through a current showStatus-enabled group membership.',
      ...secured,
      params: statusIdParamsSchema,
      response: { 200: statusSchema, 400: validationError, 401: unauthorizedError, 404: notFoundError },
    },
  }, async (request) => getStatus(db, await authenticate(request.headers.authorization), request.params.id));

  typedApp.get('/users/:id/statuses', {
    schema: {
      tags: ['Statuses'],
      summary: 'List visible statuses for a user',
      description: 'Owners receive all statuses; other viewers receive statuses selected for a current showStatus-enabled shared group.',
      ...secured,
      params: userStatusesParamsSchema,
      response: {
        200: statusListSchema,
        400: validationError,
        401: unauthorizedError,
        404: errorResponseSchema.describe('USER_NOT_FOUND'),
      },
    },
  }, async (request) => getUserStatuses(
    db,
    await authenticate(request.headers.authorization),
    request.params.id,
  ));

  typedApp.patch('/statuses/:id', {
    validatorCompiler: ({ httpPart }) => httpPart === 'body'
      ? () => ({ value: undefined })
      : (value) => {
          const result = statusIdParamsSchema.safeParse(value);
          return result.success ? { value: result.data } : { error: result.error };
        },
    schema: {
      tags: ['Statuses'],
      summary: 'Update an owned status',
      description: 'Accepts partial metadata. imageAction retains, removes, or replaces the image; replace requires an image part.',
      ...secured,
      consumes: ['multipart/form-data'],
      params: statusIdParamsSchema,
      body: updateStatusBodySchema,
      response: {
        200: statusSchema,
        400: validationError,
        401: unauthorizedError,
        404: notFoundError,
        413: errorResponseSchema.describe('STATUS_IMAGE_TOO_LARGE'),
      },
    },
  }, async (request) => {
    const actorId = await authenticate(request.headers.authorization);
    try {
      const { metadata, image } = await parseMultipartStatus(request, updateStatusMetadataSchema);
      const before = await realtime.audience(request.params.id);
      const result = await updateStatus({
        db,
        storage,
        actorId,
        statusId: request.params.id,
        input: metadata,
        ...(image ? { image } : {}),
      });
      await realtime.publish('status:updated', result.id, [...new Set([...before, ...await realtime.audience(result.id)])]);
      return result;
    } catch (error) {
      if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
        throw statusImageTooLarge();
      }
      throw error;
    }
  });

  typedApp.delete('/statuses/:id', {
    schema: {
      tags: ['Statuses'],
      summary: 'Delete an owned status',
      description: 'Deletes an owned status, visibility rules, and optional image.',
      ...secured,
      params: statusIdParamsSchema,
      response: {
        200: successResponseSchema,
        400: validationError,
        401: unauthorizedError,
        404: notFoundError,
      },
    },
  }, async (request) => {
    const before = await realtime.audience(request.params.id);
    await removeStatus({
      db,
      storage,
      actorId: await authenticate(request.headers.authorization),
      statusId: request.params.id,
    });
    await realtime.publish('status:deleted', request.params.id, before);
    return { success: true as const };
  });

  typedApp.get('/statuses/:id/image', {
    schema: {
      tags: ['Statuses'],
      summary: 'Get a protected status image',
      description: 'Returns image bytes only when the authenticated viewer can currently view the status.',
      ...secured,
      produces: ['image/jpeg', 'image/png', 'image/webp'],
      params: statusIdParamsSchema,
      response: { 200: statusImageResponseSchema, 400: validationError, 401: unauthorizedError, 404: notFoundError },
    },
  }, async (request, reply) => {
    const image = await getStatusImage({
      db,
      storage,
      actorId: await authenticate(request.headers.authorization),
      statusId: request.params.id,
    });
    reply.hijack();
    reply.raw.statusCode = 200;
    reply.raw.setHeader('Content-Type', image.contentType);
    reply.raw.setHeader('Cache-Control', 'private, no-store');
    reply.raw.end(image.body);
    return reply;
  });
}
