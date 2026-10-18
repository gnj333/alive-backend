import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import { notifyFriendAction, type PushNotifier } from '../notifications/notification.service.js';
import {
  blockedUserListSchema,
  blockedUserSchema,
  createFriendRequestBodySchema,
  errorResponseSchema,
  friendListSchema,
  friendRequestListSchema,
  friendRequestSchema,
  resourceIdParamsSchema,
  socialUserSchema,
  successResponseSchema,
  userIdParamsSchema,
  userSearchQuerySchema,
  userSearchResponseSchema,
} from './friend.schema.js';
import {
  acceptIncomingFriendRequest,
  blockUser,
  cancelOwnFriendRequest,
  createFriendRequest,
  deleteFriend,
  getBlockedUsers,
  getFriends,
  getIncomingFriendRequests,
  getOutgoingFriendRequests,
  rejectIncomingFriendRequest,
  searchVisibleUsers,
  unblockBlockedUser,
} from './friend.service.js';

export async function registerFriendRoutes(
  app: FastifyInstance,
  db: Database,
  authConfig: AuthTokenConfig,
  notify: PushNotifier,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const authenticate = (authorization: string | undefined) =>
    authenticateAccessToken(db, bearerToken(authorization), authConfig);
  const secured = { security: [{ bearerAuth: [] }] };
  const validationErrorSchema = errorResponseSchema.describe('VALIDATION_ERROR');
  const unauthorizedErrorSchema = errorResponseSchema.describe('UNAUTHORIZED');

  typedApp.get('/users/search', {
    schema: {
      tags: ['Users', 'Friends'],
      summary: 'Search users',
      description: 'Searches login and display name, excluding the current user and users blocked in either direction.',
      ...secured,
      querystring: userSearchQuerySchema,
      response: { 200: userSearchResponseSchema, 400: validationErrorSchema, 401: unauthorizedErrorSchema },
    },
  }, async (request) => searchVisibleUsers(db, await authenticate(request.headers.authorization), request.query));

  typedApp.post('/friend-requests', {
    schema: {
      tags: ['Friends'],
      summary: 'Send a friend request',
      description: 'Creates one pending request for an unordered user pair. Self, blocked, and existing-friend requests are rejected.',
      ...secured,
      body: createFriendRequestBodySchema,
      response: {
        201: friendRequestSchema,
        400: errorResponseSchema.describe('VALIDATION_ERROR or SELF_FRIEND_REQUEST'),
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('USER_NOT_FOUND'),
        409: errorResponseSchema.describe('FRIEND_REQUEST_NOT_ALLOWED or FRIEND_REQUEST_ALREADY_EXISTS'),
      },
    },
  }, async (request, reply) => {
    const actorId = await authenticate(request.headers.authorization);
    const result = await createFriendRequest(db, actorId, request.body.receiverId);
    await notifyFriendAction(db, notify, request.body.receiverId, actorId, { kind: 'friend-request', requestId: result.id });
    return reply.code(201).send(result);
  });

  typedApp.get('/friend-requests/incoming', {
    schema: {
      tags: ['Friends'],
      summary: 'List incoming friend requests',
      description: 'Returns requests that the authenticated user may accept or reject.',
      ...secured,
      response: { 200: friendRequestListSchema, 401: unauthorizedErrorSchema },
    },
  }, async (request) => getIncomingFriendRequests(db, await authenticate(request.headers.authorization)));

  typedApp.get('/friend-requests/outgoing', {
    schema: {
      tags: ['Friends'],
      summary: 'List outgoing friend requests',
      description: 'Returns requests that the authenticated sender may cancel.',
      ...secured,
      response: { 200: friendRequestListSchema, 401: unauthorizedErrorSchema },
    },
  }, async (request) => getOutgoingFriendRequests(db, await authenticate(request.headers.authorization)));

  typedApp.delete('/friend-requests/:id', {
    schema: {
      tags: ['Friends'],
      summary: 'Cancel a friend request',
      description: 'Cancels a request only when the authenticated user is its sender.',
      ...secured,
      params: resourceIdParamsSchema,
      response: {
        200: successResponseSchema,
        400: validationErrorSchema,
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('FRIEND_REQUEST_NOT_FOUND'),
      },
    },
  }, async (request) => {
    await cancelOwnFriendRequest(db, await authenticate(request.headers.authorization), request.params.id);
    return { success: true as const };
  });

  typedApp.post('/friend-requests/:id/accept', {
    schema: {
      tags: ['Friends'],
      summary: 'Accept a friend request',
      description: 'Atomically creates the friendship and removes the request. Only the receiver may accept it.',
      ...secured,
      params: resourceIdParamsSchema,
      response: {
        200: socialUserSchema,
        400: validationErrorSchema,
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('FRIEND_REQUEST_NOT_FOUND'),
        409: errorResponseSchema.describe('FRIEND_REQUEST_NOT_ALLOWED'),
      },
    },
  }, async (request) => {
    const actorId = await authenticate(request.headers.authorization);
    const friend = await acceptIncomingFriendRequest(db, actorId, request.params.id);
    await notifyFriendAction(db, notify, friend.id, actorId, { kind: 'request-accepted' });
    return friend;
  });

  typedApp.post('/friend-requests/:id/reject', {
    schema: {
      tags: ['Friends'],
      summary: 'Reject a friend request',
      description: 'Removes a request only when the authenticated user is its receiver.',
      ...secured,
      params: resourceIdParamsSchema,
      response: {
        200: successResponseSchema,
        400: validationErrorSchema,
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('FRIEND_REQUEST_NOT_FOUND'),
      },
    },
  }, async (request) => {
    await rejectIncomingFriendRequest(db, await authenticate(request.headers.authorization), request.params.id);
    return { success: true as const };
  });

  typedApp.get('/friends', {
    schema: {
      tags: ['Friends'],
      summary: 'List friends',
      description: "Returns the authenticated user's friends with public profile and relationship data.",
      ...secured,
      response: { 200: friendListSchema, 401: unauthorizedErrorSchema },
    },
  }, async (request) => getFriends(db, await authenticate(request.headers.authorization)));

  typedApp.delete('/friends/:userId', {
    schema: {
      tags: ['Friends'],
      summary: 'Remove a friend',
      description: 'Removes the friendship between the authenticated user and the specified user.',
      ...secured,
      params: userIdParamsSchema,
      response: {
        200: successResponseSchema,
        400: validationErrorSchema,
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('FRIENDSHIP_NOT_FOUND'),
      },
    },
  }, async (request) => {
    await deleteFriend(db, await authenticate(request.headers.authorization), request.params.userId);
    return { success: true as const };
  });

  typedApp.get('/blocked-users', {
    schema: {
      tags: ['Friends'],
      summary: 'List blocked users',
      description: 'Returns users blocked by the authenticated user. Incoming blocks are not disclosed.',
      ...secured,
      response: { 200: blockedUserListSchema, 401: unauthorizedErrorSchema },
    },
  }, async (request) => getBlockedUsers(db, await authenticate(request.headers.authorization)));

  typedApp.put('/blocked-users/:userId', {
    schema: {
      tags: ['Friends'],
      summary: 'Block a user',
      description: 'Idempotently blocks a user and atomically removes requests and friendship in both directions.',
      ...secured,
      params: userIdParamsSchema,
      response: {
        200: blockedUserSchema,
        400: errorResponseSchema.describe('VALIDATION_ERROR or SELF_BLOCK'),
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('USER_NOT_FOUND'),
      },
    },
  }, async (request) => blockUser(db, await authenticate(request.headers.authorization), request.params.userId));

  typedApp.delete('/blocked-users/:userId', {
    schema: {
      tags: ['Friends'],
      summary: 'Unblock a user',
      description: "Removes the authenticated user's block. Previous requests and friendship are not restored.",
      ...secured,
      params: userIdParamsSchema,
      response: {
        200: successResponseSchema,
        400: validationErrorSchema,
        401: unauthorizedErrorSchema,
        404: errorResponseSchema.describe('BLOCKED_USER_NOT_FOUND'),
      },
    },
  }, async (request) => {
    await unblockBlockedUser(db, await authenticate(request.headers.authorization), request.params.userId);
    return { success: true as const };
  });
}
