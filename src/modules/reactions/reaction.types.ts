import type { z } from 'zod';

import type {
  reactionListSchema,
  reactionSummarySchema,
  reactionTypeSchema,
  setReactionBodySchema,
} from './reaction.schema.js';

export type ReactionType = z.infer<typeof reactionTypeSchema>;
export type SetReactionInput = z.infer<typeof setReactionBodySchema>;
export type ReactionSummary = z.infer<typeof reactionSummarySchema>;
export type ReactionList = z.infer<typeof reactionListSchema>;
