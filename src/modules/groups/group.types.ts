import type { z } from 'zod';

import type {
  createGroupBodySchema,
  groupKindSchema,
  groupMemberSchema,
  groupPermissionsSchema,
  groupSchema,
  updateGroupBodySchema,
} from './group.schema.js';

export type GroupKind = z.infer<typeof groupKindSchema>;
export type GroupPermissions = z.infer<typeof groupPermissionsSchema>;
export type CreateGroupInput = z.infer<typeof createGroupBodySchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupBodySchema>;
export type Group = z.infer<typeof groupSchema>;
export type GroupMember = z.infer<typeof groupMemberSchema>;
