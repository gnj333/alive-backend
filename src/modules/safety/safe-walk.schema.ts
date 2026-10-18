import { z } from 'zod';

export { errorResponseSchema } from '../auth/auth.schema.js';

export const startSafeWalkSchema = z.object({ observerIds: z.array(z.uuid()).min(1).max(20).refine((ids) => new Set(ids).size === ids.length, 'Observers must be unique') });
export const safeWalkParamsSchema = z.object({ id: z.uuid() });
export const safeWalkSchema = z.object({
  id: z.uuid(),
  owner: z.object({ id: z.uuid(), login: z.string(), displayName: z.string().nullable(), avatarUrl: z.string().nullable() }),
  observerIds: z.array(z.uuid()),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  location: z.object({ latitude: z.number(), longitude: z.number(), accuracy: z.number().nullable(), updatedAt: z.iso.datetime() }).nullable()
    .describe('Current last known location, returned only if showLocation and sharing are still enabled for this viewer'),
});
export const safeWalkListSchema = z.object({ items: z.array(safeWalkSchema) });
