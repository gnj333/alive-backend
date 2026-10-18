import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';
import { reactionTypeSchema } from '../reactions/reaction.schema.js';
import { statusSchema } from '../statuses/status.schema.js';

export const feedQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const feedAuthorSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.url().nullable(),
});

export const feedItemSchema = statusSchema.extend({
  author: feedAuthorSchema,
  reactionCount: z.number().int().nonnegative(),
  viewerReaction: reactionTypeSchema.nullable(),
  commentCount: z.number().int().nonnegative(),
});

export const feedResponseSchema = z.object({
  items: z.array(feedItemSchema),
  limit: z.number().int().min(1).max(50),
  offset: z.number().int().nonnegative(),
  nextOffset: z.number().int().nonnegative().nullable(),
});

export { errorResponseSchema };
