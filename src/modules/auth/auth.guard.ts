import type { Database } from '../../db/client.js';
import { unauthorized } from './auth.errors.js';
import { findActiveSession } from './auth.repository.js';
import { verifyAccessToken } from './auth.tokens.js';
import type { AuthTokenConfig } from './auth.types.js';

export function bearerToken(authorization: string | undefined): string {
  const [scheme, token] = authorization?.split(' ') ?? [];
  if (scheme !== 'Bearer' || !token) {
    throw unauthorized();
  }
  return token;
}

export async function authenticateAccessToken(
  db: Database,
  accessToken: string,
  config: AuthTokenConfig,
): Promise<string> {
  return (await authenticateSession(db, accessToken, config)).userId;
}

export async function authenticateSession(
  db: Database,
  accessToken: string,
  config: AuthTokenConfig,
): Promise<{ userId: string; sessionId: string }> {
  const claims = await verifyAccessToken(accessToken, config);
  const session = await findActiveSession(db, claims.sessionId, claims.userId);
  if (!session) {
    throw unauthorized();
  }
  return { userId: claims.userId, sessionId: claims.sessionId };
}
