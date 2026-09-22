import type { z } from 'zod';

import type {
  blockedUserSchema,
  friendRequestSchema,
  relationshipSchema,
  socialUserSchema,
  userSearchQuerySchema,
  userSearchResponseSchema,
} from './friend.schema.js';

export type Relationship = z.infer<typeof relationshipSchema>;
export type SocialUser = z.infer<typeof socialUserSchema>;
export type FriendRequest = z.infer<typeof friendRequestSchema>;
export type BlockedUser = z.infer<typeof blockedUserSchema>;
export type UserSearchQuery = z.infer<typeof userSearchQuerySchema>;
export type UserSearchResponse = z.infer<typeof userSearchResponseSchema>;
