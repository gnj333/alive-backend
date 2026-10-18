import { z } from 'zod';

import { commentUserSchema } from '../comments/comment.schema.js';

export const recordedViewSchema = z.object({ statusId: z.uuid(), success: z.literal(true) });
export const statusViewsSchema = z.object({
  statusId: z.uuid(),
  viewCount: z.number().int().nonnegative(),
  items: z.array(z.object({
    id: z.uuid(),
    user: commentUserSchema,
    createdAt: z.iso.datetime(),
  })),
});
