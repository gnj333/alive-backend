import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';
import { statusIdParamsSchema } from '../statuses/status.schema.js';

export const reactionTypeSchema = z.enum(['HEART', 'LIKE', 'FIRE', 'LAUGH', 'SAD']);

export const setReactionBodySchema = z.strictObject({ type: reactionTypeSchema });

export const reactionUserSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.url().nullable(),
});

export const reactionSchema = z.object({
  id: z.uuid(),
  type: reactionTypeSchema,
  user: reactionUserSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const reactionSummarySchema = z.object({
  statusId: z.uuid(),
  reactionCount: z.number().int().nonnegative(),
  viewerReaction: reactionTypeSchema.nullable(),
});

export const reactionListSchema = reactionSummarySchema.extend({
  items: z.array(reactionSchema),
});

export { errorResponseSchema, statusIdParamsSchema };
