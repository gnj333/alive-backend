import { z } from 'zod';

import { errorResponseSchema } from '../auth/auth.schema.js';

export { errorResponseSchema };
export const pushTokenSchema = z.object({
  token: z.string().min(1).max(256).regex(/^ExponentPushToken\[[^\]\s]+\]$|^ExpoPushToken\[[^\]\s]+\]$/).describe('Expo push token from the device'),
});
export const successSchema = z.object({ success: z.literal(true) });
