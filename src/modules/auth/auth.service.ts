import { randomUUID, timingSafeEqual } from 'node:crypto';

import argon2 from 'argon2';

import type { Database } from '../../db/client.js';
import { removeSessionPushTokens } from '../notifications/notification.repository.js';
import { invalidCredentials, invalidRefreshToken, loginAlreadyExists, unauthorized } from './auth.errors.js';
import { authenticateAccessToken } from './auth.guard.js';
import {
  createSession,
  createUserWithSession,
  findActiveSession,
  findUserById,
  findUserByLogin,
  revokeSession,
  rotateSession,
  type UserRecord,
} from './auth.repository.js';
import {
  createTokenPair,
  hashRefreshToken,
  verifyRefreshToken,
} from './auth.tokens.js';
import type { AuthResult, AuthTokenConfig, AuthUser, TokenPair } from './auth.types.js';

function toAuthUser(user: UserRecord): AuthUser {
  return {
    id: user.id,
    login: user.login,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function tokenHashesMatch(first: string, second: string): boolean {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);
  return firstBuffer.length === secondBuffer.length && timingSafeEqual(firstBuffer, secondBuffer);
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

async function issueSession(
  db: Database,
  userId: string,
  config: AuthTokenConfig,
): Promise<TokenPair> {
  const sessionId = randomUUID();
  const tokens = await createTokenPair({ userId, sessionId, config });
  await createSession(db, {
    id: sessionId,
    userId,
    refreshTokenHash: hashRefreshToken(tokens.refreshToken),
    expiresAt: new Date(Date.now() + config.refreshTtlSeconds * 1000),
  });
  return tokens;
}

export async function registerUser(
  db: Database,
  input: { login: string; password: string },
  config: AuthTokenConfig,
): Promise<AuthResult> {
  const login = input.login.trim().toLowerCase();

  if (await findUserByLogin(db, login)) {
    throw loginAlreadyExists();
  }

  const userId = randomUUID();
  const sessionId = randomUUID();
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const tokens = await createTokenPair({ userId, sessionId, config });

  try {
    const user = await createUserWithSession(db, {
      userId,
      login,
      passwordHash,
      sessionId,
      refreshTokenHash: hashRefreshToken(tokens.refreshToken),
      expiresAt: new Date(Date.now() + config.refreshTtlSeconds * 1000),
    });
    return { user: toAuthUser(user), tokens };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw loginAlreadyExists();
    }
    throw error;
  }
}

export async function loginUser(
  db: Database,
  input: { login: string; password: string },
  config: AuthTokenConfig,
): Promise<AuthResult> {
  const user = await findUserByLogin(db, input.login.trim().toLowerCase());

  if (!user || !(await argon2.verify(user.passwordHash, input.password))) {
    throw invalidCredentials();
  }

  return { user: toAuthUser(user), tokens: await issueSession(db, user.id, config) };
}

export async function refreshSession(
  db: Database,
  refreshToken: string,
  config: AuthTokenConfig,
): Promise<TokenPair> {
  const claims = await verifyRefreshToken(refreshToken, config);
  const session = await findActiveSession(db, claims.sessionId, claims.userId);

  if (!session || !tokenHashesMatch(session.refreshTokenHash, hashRefreshToken(refreshToken))) {
    throw invalidRefreshToken();
  }

  const tokens = await createTokenPair({
    userId: claims.userId,
    sessionId: claims.sessionId,
    config,
  });
  const rotated = await rotateSession(db, {
    sessionId: claims.sessionId,
    previousRefreshTokenHash: session.refreshTokenHash,
    refreshTokenHash: hashRefreshToken(tokens.refreshToken),
    expiresAt: new Date(Date.now() + config.refreshTtlSeconds * 1000),
  });
  if (!rotated) {
    throw invalidRefreshToken();
  }
  return tokens;
}

export async function logoutSession(
  db: Database,
  refreshToken: string,
  config: AuthTokenConfig,
): Promise<void> {
  const claims = await verifyRefreshToken(refreshToken, config);
  const session = await findActiveSession(db, claims.sessionId, claims.userId);

  if (!session || !tokenHashesMatch(session.refreshTokenHash, hashRefreshToken(refreshToken))) {
    throw invalidRefreshToken();
  }

  await revokeSession(db, claims.sessionId);
  await removeSessionPushTokens(db, claims.sessionId);
}

export async function getAuthenticatedUser(
  db: Database,
  accessToken: string,
  config: AuthTokenConfig,
): Promise<AuthUser> {
  const userId = await authenticateAccessToken(db, accessToken, config);
  const user = await findUserById(db, userId);

  if (!user) {
    throw unauthorized();
  }

  return toAuthUser(user);
}
