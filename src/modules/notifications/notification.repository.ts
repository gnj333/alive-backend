import { and, eq, gt, inArray, isNull } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { profiles, pushTokens, sessions, statuses, users } from '../../db/schema.js';

export async function getPushActorName(db: Database, userId: string): Promise<string> {
  const [actor] = await db.select({ login: users.login, displayName: profiles.displayName }).from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, userId)).limit(1);
  return actor?.displayName || actor?.login || 'Друг';
}

export async function getStatusOwnerId(db: Database, statusId: string): Promise<string | undefined> {
  const [status] = await db.select({ ownerId: statuses.ownerId }).from(statuses).where(eq(statuses.id, statusId)).limit(1);
  return status?.ownerId;
}

export async function registerPushToken(db: Database, userId: string, sessionId: string, token: string): Promise<void> {
  await db.insert(pushTokens).values({ token, userId, sessionId }).onConflictDoUpdate({
    target: pushTokens.token,
    set: { userId, sessionId, updatedAt: new Date() },
  });
}

export async function unregisterPushToken(db: Database, userId: string, sessionId: string, token: string): Promise<void> {
  await db.delete(pushTokens).where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId), eq(pushTokens.sessionId, sessionId)));
}

export async function removeSessionPushTokens(db: Database, sessionId: string): Promise<void> {
  await db.delete(pushTokens).where(eq(pushTokens.sessionId, sessionId));
}

export async function removeInvalidPushTokens(db: Database, tokens: string[]): Promise<void> {
  if (tokens.length > 0) await db.delete(pushTokens).where(inArray(pushTokens.token, tokens));
}

export async function listActivePushTokens(db: Database, userId: string): Promise<string[]> {
  const rows = await db.select({ token: pushTokens.token }).from(pushTokens)
    .innerJoin(sessions, eq(pushTokens.sessionId, sessions.id))
    .where(and(eq(pushTokens.userId, userId), eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())));
  return rows.map(({ token }) => token);
}
