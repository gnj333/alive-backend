import { createHash, randomUUID } from 'node:crypto';

import { jwtVerify, SignJWT } from 'jose';

import { invalidRefreshToken, unauthorized } from './auth.errors.js';
import type { AuthTokenConfig, TokenPair } from './auth.types.js';

const encoder = new TextEncoder();

function secret(value: string): Uint8Array {
  return encoder.encode(value);
}

export async function createTokenPair(params: {
  userId: string;
  sessionId: string;
  config: AuthTokenConfig;
}): Promise<TokenPair> {
  const { userId, sessionId, config } = params;
  const now = Math.floor(Date.now() / 1000);
  const claims = { sid: sessionId };

  const accessToken = await new SignJWT({ ...claims, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuedAt(now)
    .setExpirationTime(now + config.accessTtlSeconds)
    .sign(secret(config.accessSecret));
  const refreshToken = await new SignJWT({ ...claims, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuedAt(now)
    .setExpirationTime(now + config.refreshTtlSeconds)
    .sign(secret(config.refreshSecret));

  return {
    accessToken,
    refreshToken,
    accessTokenExpiresIn: config.accessTtlSeconds,
    refreshTokenExpiresIn: config.refreshTtlSeconds,
  };
}

export async function verifyAccessToken(
  token: string,
  config: AuthTokenConfig,
): Promise<{ userId: string; sessionId: string }> {
  try {
    const { payload } = await jwtVerify(token, secret(config.accessSecret));

    if (payload.type !== 'access' || !payload.sub || typeof payload.sid !== 'string') {
      throw unauthorized();
    }

    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    throw unauthorized();
  }
}

export async function verifyRefreshToken(
  token: string,
  config: AuthTokenConfig,
): Promise<{ userId: string; sessionId: string }> {
  try {
    const { payload } = await jwtVerify(token, secret(config.refreshSecret));

    if (payload.type !== 'refresh' || !payload.sub || typeof payload.sid !== 'string') {
      throw invalidRefreshToken();
    }

    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    throw invalidRefreshToken();
  }
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
