import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import {
  createGroupBodySchema,
  errorResponseSchema,
  groupIdParamsSchema,
  groupListSchema,
  groupMemberListSchema,
  groupMemberParamsSchema,
  groupMemberSchema,
  groupSchema,
  successResponseSchema,
  updateGroupBodySchema,
} from './group.schema.js';
import {
  addGroupMember,
  createGroup,
  deleteGroup,
  deleteGroupMember,
  getGroup,
  getGroupMembers,
  getGroups,
  updateGroup,
} from './group.service.js';

export async function registerGroupRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);
  const secured = { security: [{ bearerAuth: [] }] };
  const validationError = errorResponseSchema.describe('VALIDATION_ERROR');
  const unauthorizedError = errorResponseSchema.describe('UNAUTHORIZED');
  const notFoundError = errorResponseSchema.describe('GROUP_NOT_FOUND');

  typedApp.post('/groups', {
    schema: {
      tags: ['Groups'],
      summary: 'Create a group',
      description: 'Creates a private group owned by the authenticated user.',
      ...secured,
      body: createGroupBodySchema,
      response: { 201: groupSchema, 400: validationError, 401: unauthorizedError },
    },
  }, async (request, reply) => {
    const result = await createGroup(db, await authenticate(request.headers.authorization), request.body);
    return reply.code(201).send(result);
  });

  typedApp.get('/groups', {
    schema: {
      tags: ['Groups'],
      summary: 'List my groups',
      description: 'Returns only groups owned by the authenticated user.',
      ...secured,
      response: { 200: groupListSchema, 401: unauthorizedError },
    },
  }, async (request) => getGroups(db, await authenticate(request.headers.authorization)));

  typedApp.get('/groups/:id', {
    schema: {
      tags: ['Groups'],
      summary: 'Get my group',
      description: 'Returns an owned group. Groups owned by another user are reported as not found.',
      ...secured,
      params: groupIdParamsSchema,
      response: { 200: groupSchema, 400: validationError, 401: unauthorizedError, 404: notFoundError },
    },
  }, async (request) => getGroup(db, await authenticate(request.headers.authorization), request.params.id));

  typedApp.patch('/groups/:id', {
    schema: {
      tags: ['Groups'],
      summary: 'Update my group',
      description: 'Updates the name and/or privacy permissions of an owned group.',
      ...secured,
      params: groupIdParamsSchema,
      body: updateGroupBodySchema,
      response: { 200: groupSchema, 400: validationError, 401: unauthorizedError, 404: notFoundError },
    },
  }, async (request) => updateGroup(
    db,
    await authenticate(request.headers.authorization),
    request.params.id,
    request.body,
  ));

  typedApp.delete('/groups/:id', {
    schema: {
      tags: ['Groups'],
      summary: 'Delete my group',
      description: 'Deletes an owned group and its memberships.',
      ...secured,
      params: groupIdParamsSchema,
      response: { 200: successResponseSchema, 400: validationError, 401: unauthorizedError, 404: notFoundError },
    },
  }, async (request) => {
    await deleteGroup(db, await authenticate(request.headers.authorization), request.params.id);
    return { success: true as const };
  });

  typedApp.get('/groups/:id/members', {
    schema: {
      tags: ['Groups'],
      summary: 'List group members',
      description: 'Returns memberships for an owned group.',
      ...secured,
      params: groupIdParamsSchema,
      response: { 200: groupMemberListSchema, 400: validationError, 401: unauthorizedError, 404: notFoundError },
    },
  }, async (request) => getGroupMembers(
    db,
    await authenticate(request.headers.authorization),
    request.params.id,
  ));

  typedApp.put('/groups/:id/members/:userId', {
    schema: {
      tags: ['Groups'],
      summary: 'Add a friend to a group',
      description: 'Idempotently adds a current friend to an owned group.',
      ...secured,
      params: groupMemberParamsSchema,
      response: {
        200: groupMemberSchema,
        400: validationError,
        401: unauthorizedError,
        404: errorResponseSchema.describe('GROUP_NOT_FOUND or FRIENDSHIP_NOT_FOUND'),
      },
    },
  }, async (request) => addGroupMember(
    db,
    await authenticate(request.headers.authorization),
    request.params.id,
    request.params.userId,
  ));

  typedApp.delete('/groups/:id/members/:userId', {
    schema: {
      tags: ['Groups'],
      summary: 'Remove a group member',
      description: 'Removes a friend membership from an owned group.',
      ...secured,
      params: groupMemberParamsSchema,
      response: {
        200: successResponseSchema,
        400: validationError,
        401: unauthorizedError,
        404: errorResponseSchema.describe('GROUP_NOT_FOUND or GROUP_MEMBER_NOT_FOUND'),
      },
    },
  }, async (request) => {
    await deleteGroupMember(
      db,
      await authenticate(request.headers.authorization),
      request.params.id,
      request.params.userId,
    );
    return { success: true as const };
  });
}
