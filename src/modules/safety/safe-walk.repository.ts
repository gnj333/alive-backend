import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { blockedUsers, friendships, profiles, safeWalkObservers, safeWalkSessions, userLocations, users } from '../../db/schema.js';
import { listVisibleLocationUserIds } from '../location/location.repository.js';

export async function eligibleObservers(db: Database, ownerId: string, observerIds: string[]): Promise<boolean> {
  if (!observerIds.length || observerIds.includes(ownerId)) return false;
  const visible = await Promise.all(observerIds.map((id) => listVisibleLocationUserIds(db, id)));
  return visible.every((ids) => ids.includes(ownerId));
}

export async function ownerHasLocation(db: Database, ownerId: string): Promise<boolean> {
  const [row] = await db.select({ id: userLocations.userId }).from(userLocations).where(eq(userLocations.userId, ownerId)).limit(1);
  return !!row;
}

export async function insertSafeWalk(db: Database, ownerId: string, observerIds: string[], id: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(safeWalkSessions).values({ id, ownerId })
      .onConflictDoNothing({ target: safeWalkSessions.ownerId, where: sql`${safeWalkSessions.finishedAt} is null` }).returning({ id: safeWalkSessions.id });
    if (!row) return false;
    await tx.insert(safeWalkObservers).values(observerIds.map((userId) => ({ sessionId: id, userId })));
    return true;
  });
}

// A saved observer can read session metadata only while still a friend and not blocked.
function canReadSession(viewerId: string) {
  return or(eq(safeWalkSessions.ownerId, viewerId), sql`exists (
    select 1 from ${safeWalkObservers}
    inner join ${friendships} on ((${friendships.userLowId} = ${viewerId} and ${friendships.userHighId} = ${safeWalkSessions.ownerId})
      or (${friendships.userHighId} = ${viewerId} and ${friendships.userLowId} = ${safeWalkSessions.ownerId}))
    where ${safeWalkObservers.sessionId} = ${safeWalkSessions.id} and ${safeWalkObservers.userId} = ${viewerId}
      and not exists (select 1 from ${blockedUsers} where
        (${blockedUsers.blockerId} = ${viewerId} and ${blockedUsers.blockedId} = ${safeWalkSessions.ownerId})
        or (${blockedUsers.blockerId} = ${safeWalkSessions.ownerId} and ${blockedUsers.blockedId} = ${viewerId}))
  )`);
}

const selection = {
  id: safeWalkSessions.id, ownerId: safeWalkSessions.ownerId, startedAt: safeWalkSessions.startedAt,
  finishedAt: safeWalkSessions.finishedAt, login: users.login, displayName: profiles.displayName, avatarUrl: profiles.avatarUrl,
};

export async function findSafeWalk(db: Database, viewerId: string, id: string) {
  const [row] = await db.select(selection).from(safeWalkSessions)
    .innerJoin(users, eq(users.id, safeWalkSessions.ownerId)).leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(safeWalkSessions.id, id), canReadSession(viewerId))).limit(1);
  return row;
}

export async function listSafeWalks(db: Database, viewerId: string) {
  return db.select(selection).from(safeWalkSessions)
    .innerJoin(users, eq(users.id, safeWalkSessions.ownerId)).leftJoin(profiles, eq(profiles.userId, users.id))
    .where(canReadSession(viewerId)).orderBy(desc(safeWalkSessions.startedAt), desc(safeWalkSessions.id)).limit(30);
}

export async function getObserverIds(db: Database, sessionId: string): Promise<string[]> {
  const rows = await db.select({ userId: safeWalkObservers.userId }).from(safeWalkObservers).where(eq(safeWalkObservers.sessionId, sessionId));
  return rows.map((row) => row.userId);
}

export async function listObserverIds(db: Database, sessionIds: string[]): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (!sessionIds.length) return result;
  const rows = await db.select({ sessionId: safeWalkObservers.sessionId, userId: safeWalkObservers.userId })
    .from(safeWalkObservers).where(inArray(safeWalkObservers.sessionId, sessionIds));
  for (const row of rows) result.set(row.sessionId, [...(result.get(row.sessionId) ?? []), row.userId]);
  return result;
}

export async function finishOwnedSafeWalk(db: Database, ownerId: string, id: string): Promise<boolean> {
  const rows = await db.update(safeWalkSessions).set({ finishedAt: new Date() })
    .where(and(eq(safeWalkSessions.id, id), eq(safeWalkSessions.ownerId, ownerId), isNull(safeWalkSessions.finishedAt)))
    .returning({ id: safeWalkSessions.id });
  return rows.length === 1;
}
