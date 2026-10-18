import 'dotenv/config';

import { z } from 'zod';

const DEVELOPMENT_ACCESS_SECRET = 'development-access-secret-change-me';
const DEVELOPMENT_REFRESH_SECRET = 'development-refresh-secret-change-me';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3200),
  DATABASE_URL: z.url().default('postgres://pulse:pulse@localhost:5432/pulse'),
  CORS_ORIGIN: z.string().min(1).default('*'),
  JWT_ACCESS_SECRET: z.string().min(32).default(DEVELOPMENT_ACCESS_SECRET),
  JWT_REFRESH_SECRET: z.string().min(32).default(DEVELOPMENT_REFRESH_SECRET),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(2_592_000),
  S3_ENDPOINT: z.url().default('http://localhost:9000'),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(1).default('pulse'),
  S3_ACCESS_KEY: z.string().min(1).default('pulse'),
  S3_SECRET_KEY: z.string().min(1).default('pulse-development-secret'),
  S3_PUBLIC_URL: z.url().default('http://localhost:9000/pulse'),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
}).superRefine((env, context) => {
  if (
    env.NODE_ENV === 'production' &&
    [DEVELOPMENT_ACCESS_SECRET, DEVELOPMENT_REFRESH_SECRET].includes(env.JWT_ACCESS_SECRET)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['JWT_ACCESS_SECRET'],
      message: 'Production must use non-default JWT secrets',
    });
  }

  if (
    env.NODE_ENV === 'production' &&
    [DEVELOPMENT_ACCESS_SECRET, DEVELOPMENT_REFRESH_SECRET].includes(env.JWT_REFRESH_SECRET)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['JWT_REFRESH_SECRET'],
      message: 'Production must use non-default JWT secrets',
    });
  }
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    throw new Error(`Invalid environment configuration: ${z.prettifyError(result.error)}`);
  }

  return result.data;
}
