import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';

export const groupKindSchema = z.enum(['family', 'friends', 'colleagues', 'partner', 'custom']);
const groupNameSchema = z.string().trim().min(1).max(80);

export const createGroupBodySchema = z.strictObject({
  kind: groupKindSchema,
  name: groupNameSchema,
});

export const groupPermissionsSchema = z.strictObject({
  showStatus: z.boolean(),
  showLocation: z.boolean(),
  showActivity: z.boolean(),
  showBattery: z.boolean(),
});

export const updateGroupBodySchema = z.strictObject({
  name: groupNameSchema.optional(),
  permissions: groupPermissionsSchema.optional(),
}).refine((input) => input.name !== undefined || input.permissions !== undefined, {
  message: 'At least one group field must be provided',
});
export const groupIdParamsSchema = z.object({ id: z.uuid() });
export const groupMemberParamsSchema = z.object({ id: z.uuid(), userId: z.uuid() });

export const groupSchema = z.object({
  id: z.uuid(),
  kind: groupKindSchema,
  name: z.string(),
  memberCount: z.number().int().nonnegative(),
  permissions: groupPermissionsSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const groupListSchema = z.object({ items: z.array(groupSchema) });

export const groupMemberUserSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  mood: z.string().nullable(),
});

export const groupMemberSchema = z.object({
  id: z.uuid(),
  user: groupMemberUserSchema,
  createdAt: z.iso.datetime(),
});

export const groupMemberListSchema = z.object({ items: z.array(groupMemberSchema) });
export const successResponseSchema = z.object({ success: z.literal(true) });
export { errorResponseSchema };
