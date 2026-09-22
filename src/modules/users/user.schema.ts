import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';
import { relationshipSchema } from '../friends/friend.schema.js';

const nullableText = (max: number) => z.string().trim().min(1).max(max).nullable();

export const userProfileSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  bio: z.string().nullable(),
  mood: z.string().nullable(),
  relationship: relationshipSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const updateProfileBodySchema = z
  .object({
    displayName: nullableText(80).optional(),
    bio: nullableText(500).optional(),
    mood: nullableText(80).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' });

export const userParamsSchema = z.object({ id: z.uuid() });

export const avatarUploadBodySchema = z.object({
  avatar: z.string().meta({ format: 'binary', description: 'JPEG, PNG or WebP image up to 5 MB' }),
});

export const avatarUploadResponseSchema = z.object({ avatarUrl: z.url() });
export { errorResponseSchema };
