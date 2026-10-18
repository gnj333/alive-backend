import { z } from 'zod';

export { errorResponseSchema } from '../auth/auth.schema.js';

export const heartbeatInputSchema = z.object({ batteryLevel: z.number().int().min(0).max(100).nullable() });
export const heartbeatParamsSchema = z.object({ id: z.uuid() });
export const heartbeatSchema = z.object({
  userId: z.uuid(),
  lastActiveAt: z.iso.datetime().nullable().describe('Available with showActivity'),
  lastLocationAt: z.iso.datetime().nullable().describe('Available with showLocation'),
  batteryLevel: z.number().int().min(0).max(100).nullable().describe('Available with showBattery'),
  state: z.enum(['ACTIVE', 'RECENTLY_ACTIVE', 'INACTIVE', 'UNKNOWN']).describe('Derived from lastActiveAt; UNKNOWN when activity is hidden or unavailable'),
});
