import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';

export const relationshipSchema = z.object({
  status: z.enum(['none', 'incoming_request', 'outgoing_request', 'friend']),
  requestId: z.uuid().nullable(),
});

export const socialUserSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  mood: z.string().nullable(),
  relationship: relationshipSchema,
});

export const userSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const userSearchResponseSchema = z.object({
  items: z.array(socialUserSchema),
  limit: z.number().int(),
  offset: z.number().int(),
  nextOffset: z.number().int().nullable(),
});

export const createFriendRequestBodySchema = z.object({ receiverId: z.uuid() });
export const resourceIdParamsSchema = z.object({ id: z.uuid() });
export const userIdParamsSchema = z.object({ userId: z.uuid() });

export const friendRequestSchema = z.object({
  id: z.uuid(),
  user: socialUserSchema,
  createdAt: z.iso.datetime(),
});

export const friendRequestListSchema = z.object({ items: z.array(friendRequestSchema) });
export const friendListSchema = z.object({ items: z.array(socialUserSchema) });

export const blockedUserSchema = z.object({
  id: z.uuid(),
  user: socialUserSchema,
  createdAt: z.iso.datetime(),
});

export const blockedUserListSchema = z.object({ items: z.array(blockedUserSchema) });
export const successResponseSchema = z.object({ success: z.literal(true) });
export { errorResponseSchema };
