import { z } from 'zod';
import { statusActivityTypeSchema } from '../statuses/status.schema.js';

export { errorResponseSchema } from '../auth/auth.schema.js';

export const updateLocationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().nonnegative().nullable(),
  revision: z.uuid().describe('Current sharing revision returned by PUT /location/sharing'),
  source: z.enum(['foreground', 'background']).describe('Whether this sample was captured while the app was in use or in background'),
});

export const locationSchema = updateLocationSchema.omit({ revision: true, source: true }).extend({
  userId: z.uuid(),
  updatedAt: z.iso.datetime(),
});

export const mapLocationSchema = locationSchema.extend({
  login: z.string(),
  displayName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  status: z.object({
    text: z.string().nullable(), emoji: z.string().nullable(), activityType: statusActivityTypeSchema.nullable(),
  }).nullable().describe('Latest status visible to this viewer, or null'),
});
export const locationsSchema = z.object({ items: z.array(mapLocationSchema) });
export const successSchema = z.object({ success: z.literal(true) });
export const sharingModeSchema = z.enum(['off', 'foreground', 'always']);
export const setSharingSchema = z.object({ mode: sharingModeSchema });
export const sharingSchema = z.object({ mode: sharingModeSchema, revision: z.uuid().nullable() });
