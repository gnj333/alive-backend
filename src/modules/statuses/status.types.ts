import type { z } from 'zod';

import type {
  createStatusMetadataSchema,
  statusActivityTypeSchema,
  statusSchema,
  updateStatusMetadataSchema,
} from './status.schema.js';

export type StatusActivityType = z.infer<typeof statusActivityTypeSchema>;
export type CreateStatusInput = z.infer<typeof createStatusMetadataSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusMetadataSchema>;
export type Status = z.infer<typeof statusSchema>;
export type StatusImageInput = { body: Buffer; contentType: string };
