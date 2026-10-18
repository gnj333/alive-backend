import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';
import { statusIdParamsSchema } from '../statuses/status.schema.js';

export const createCommentBodySchema = z.strictObject({
  text: z.string().trim().min(1).max(1000),
});

export const deleteCommentParamsSchema = z.object({
  statusId: z.uuid(),
  commentId: z.uuid(),
});

export const commentUserSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.url().nullable(),
});

export const commentSchema = z.object({
  id: z.uuid(),
  text: z.string(),
  user: commentUserSchema,
  createdAt: z.iso.datetime(),
});

export const commentSummarySchema = z.object({
  statusId: z.uuid(),
  commentCount: z.number().int().nonnegative(),
});

export const commentListSchema = commentSummarySchema.extend({
  items: z.array(commentSchema),
});

export const createdCommentSchema = commentSummarySchema.extend({
  comment: commentSchema,
});

export { errorResponseSchema, statusIdParamsSchema };
