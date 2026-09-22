import type { z } from 'zod';

import type { updateProfileBodySchema, userProfileSchema } from './user.schema.js';

export type UserProfile = z.infer<typeof userProfileSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileBodySchema>;
