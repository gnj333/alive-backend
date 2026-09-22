import { and, eq, gt, isNull } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { sessions, users } from '../../db/schema.js';

export type UserRecord = typeof users.$inferSelect;

export async function findUserByLogin(db: Database, login: string): Promise<UserRecord | undefined> {
  const [user] = await db.select().from(users).where(eq(users.login, login)).limit(1);
  return user;
}

export async function findUserById(db: Database, userId: string): Promise<UserRecord | undefined> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return user;
}

export async function createUserWithSession(
  db: Database,
  params: {
    userId: string;
    login: string;
    passwordHash: string;
    sessionId: string;
    refreshTokenHash: string;
    expiresAt: Date;
  },
): Promise<UserRecord> {
  return db.transaction(async (transaction) => {
    const [user] = await transaction
      .insert(users)
      .values({ id: params.userId, login: params.login, passwordHash: params.passwordHash })
      .returning();

    if (!user) {
      throw new Error('User insert did not return a row');
    }

    await transaction.insert(sessions).values({
      id: params.sessionId,
      userId: params.userId,
      refreshTokenHash: params.refreshTokenHash,
      expiresAt: params.expiresAt,
    });

    return user;
  });
}

export async function createSession(
  db: Database,
  params: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    expiresAt: Date;
  },
): Promise<void> {
  await db.insert(sessions).values(params);
}

export async function findActiveSession(
  db: Database,
  sessionId: string,
  userId: string,
): Promise<(typeof sessions.$inferSelect) | undefined> {
  const [session] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return session;
}

export async function rotateSession(
  db: Database,
  params: {
    sessionId: string;
    previousRefreshTokenHash: string;
    refreshTokenHash: string;
    expiresAt: Date;
  },
): Promise<boolean> {
  const updated = await db
    .update(sessions)
    .set({
      refreshTokenHash: params.refreshTokenHash,
      expiresAt: params.expiresAt,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(sessions.id, params.sessionId),
        eq(sessions.refreshTokenHash, params.previousRefreshTokenHash),
        isNull(sessions.revokedAt),
      ),
    )
    .returning({ id: sessions.id });
  return updated.length === 1;
}

export async function revokeSession(db: Database, sessionId: string): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(eq(sessions.id, sessionId));
}
