import { z } from 'zod';

export const loginSchema = z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/);
export const passwordSchema = z.string().min(8).max(128);

export const registerBodySchema = z
  .object({
    login: loginSchema,
    password: passwordSchema,
    repeatPassword: z.string(),
  })
  .refine((value) => value.password === value.repeatPassword, {
    path: ['repeatPassword'],
    message: 'Passwords do not match',
  });

export const loginBodySchema = z.object({
  login: loginSchema,
  password: passwordSchema,
});

export const refreshBodySchema = z.object({ refreshToken: z.string().min(1) });

export const authUserSchema = z.object({
  id: z.uuid(),
  login: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const tokenPairSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  accessTokenExpiresIn: z.number().int().positive(),
  refreshTokenExpiresIn: z.number().int().positive(),
});

export const authResponseSchema = z.object({ user: authUserSchema, tokens: tokenPairSchema });
export const logoutResponseSchema = z.object({ success: z.literal(true) });

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
