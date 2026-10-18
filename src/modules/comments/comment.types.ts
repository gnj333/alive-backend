import type { z } from 'zod';

import type {
  commentListSchema,
  commentSchema,
  commentSummarySchema,
  createCommentBodySchema,
  createdCommentSchema,
} from './comment.schema.js';

export type CreateCommentInput = z.infer<typeof createCommentBodySchema>;
export type Comment = z.infer<typeof commentSchema>;
export type CommentList = z.infer<typeof commentListSchema>;
export type CommentSummary = z.infer<typeof commentSummarySchema>;
export type CreatedComment = z.infer<typeof createdCommentSchema>;
