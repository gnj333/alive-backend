import { z } from 'zod';
export { errorResponseSchema } from '../auth/auth.schema.js';
export const sosParamsSchema = z.object({ id: z.uuid() });
export const closeSosSchema = z.object({ state: z.enum(['resolved', 'cancelled']) });
export const sosSchema = z.object({
  id: z.uuid(), owner: z.object({ id: z.uuid(), login: z.string(), displayName: z.string().nullable(), avatarUrl: z.string().nullable() }),
  state: z.enum(['active', 'resolved', 'cancelled']), recipientCount: z.number().int(),
  createdAt: z.iso.datetime(), closedAt: z.iso.datetime().nullable(),
  location: z.object({ latitude: z.number(), longitude: z.number(), accuracy: z.number().nullable(), updatedAt: z.iso.datetime() }).nullable()
    .describe('Snapshot of the last published location at the time of SOS; null when no point was available'),
});
export const sosListSchema = z.object({ items: z.array(sosSchema) });
