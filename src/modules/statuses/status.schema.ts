import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';

export const statusActivityTypeSchema = z.enum([
  'HOME',
  'WORK',
  'DRIVING',
  'WALKING',
  'SLEEPING',
  'BUSY',
  'FREE',
  'CUSTOM',
]);

const optionalStatusText = (max: number) => z.string().trim().min(1).max(max).nullable().optional();
const visibilityGroupIdsSchema = z.array(z.uuid()).max(100).refine(
  (ids) => new Set(ids).size === ids.length,
  { message: 'Visibility group IDs must be unique' },
);

export const createStatusMetadataSchema = z.strictObject({
  text: optionalStatusText(1000),
  emoji: optionalStatusText(32),
  mood: optionalStatusText(80),
  activityType: statusActivityTypeSchema.nullable().optional(),
  visibilityGroupIds: visibilityGroupIdsSchema.default([]),
});

export const updateStatusMetadataSchema = z.strictObject({
  text: optionalStatusText(1000),
  emoji: optionalStatusText(32),
  mood: optionalStatusText(80),
  activityType: statusActivityTypeSchema.nullable().optional(),
  visibilityGroupIds: visibilityGroupIdsSchema.optional(),
  imageAction: z.enum(['retain', 'remove', 'replace']).optional(),
}).refine((input) => Object.keys(input).length > 0, { message: 'At least one field is required' });

const metadataFieldSchema = z.string().min(2).meta({
  description: 'JSON string matching the status metadata schema',
  example: JSON.stringify({ text: 'On my way', activityType: 'WALKING', visibilityGroupIds: [] }),
});
const imageFieldSchema = z.string().meta({
  format: 'binary',
  description: 'Optional JPEG, PNG or WebP image up to 5 MB',
});

export const createStatusBodySchema = z.object({
  metadata: metadataFieldSchema,
  image: imageFieldSchema.optional(),
});
export const updateStatusBodySchema = z.object({
  metadata: metadataFieldSchema,
  image: imageFieldSchema.optional(),
});
export const statusIdParamsSchema = z.object({ id: z.uuid() });
export const userStatusesParamsSchema = z.object({ id: z.uuid() });

export const statusImageSchema = z.object({
  url: z.string().describe('Authenticated relative URL for the image bytes'),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  size: z.number().int().positive().max(5 * 1024 * 1024),
});

export const statusSchema = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  text: z.string().nullable(),
  emoji: z.string().nullable(),
  mood: z.string().nullable(),
  activityType: statusActivityTypeSchema.nullable(),
  image: statusImageSchema.nullable(),
  visibilityGroupIds: z.array(z.uuid()).nullable().describe('Selected group IDs for the owner; null for other viewers'),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const statusListSchema = z.object({ items: z.array(statusSchema) });
export const statusImageResponseSchema = z.string().meta({
  format: 'binary',
  description: 'Protected JPEG, PNG or WebP image bytes',
});
export const successResponseSchema = z.object({ success: z.literal(true) });
export { errorResponseSchema };
