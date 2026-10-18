import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { blockedUsers, friendships, groupMembers, groups, profiles, sosEvents, userLocations, users } from '../../db/schema.js';

export async function familyRecipients(db: Database, ownerId: string): Promise<string[]> {
  const rows = await db.selectDistinct({ id: sql<string>`case when ${friendships.userLowId} = ${ownerId} then ${friendships.userHighId} else ${friendships.userLowId} end` })
    .from(groups).innerJoin(groupMembers, eq(groupMembers.groupId, groups.id))
    .innerJoin(friendships, eq(friendships.id, groupMembers.friendshipId))
    .where(and(eq(groups.ownerId, ownerId), eq(groups.kind, 'family'), sql`not exists (
      select 1 from ${blockedUsers} where
      (${blockedUsers.blockerId} = ${ownerId} and ${blockedUsers.blockedId} = case when ${friendships.userLowId} = ${ownerId} then ${friendships.userHighId} else ${friendships.userLowId} end)
      or (${blockedUsers.blockedId} = ${ownerId} and ${blockedUsers.blockerId} = case when ${friendships.userLowId} = ${ownerId} then ${friendships.userHighId} else ${friendships.userLowId} end)
    )`));
  return rows.map((row) => row.id);
}

export async function insertSos(db: Database, id: string, ownerId: string, recipientIds: string[]) {
  await db.transaction(async (tx) => {
    const [point] = await tx.select().from(userLocations).where(eq(userLocations.userId, ownerId)).limit(1);
    // A missing point is legitimate: emergency delivery must not depend on location sharing.
    await tx.insert(sosEvents).values({ id, ownerId, recipientIds,
      latitude: point?.latitude ?? null, longitude: point?.longitude ?? null,
      accuracy: point?.accuracy ?? null, locationUpdatedAt: point?.updatedAt ?? null });
  });
}

function visibleTo(viewerId: string) {
  return sql`(${sosEvents.ownerId} = ${viewerId} or (
    ${viewerId} = any(${sosEvents.recipientIds})
    and exists (select 1 from ${friendships} where
      (${friendships.userLowId} = ${viewerId} and ${friendships.userHighId} = ${sosEvents.ownerId})
      or (${friendships.userHighId} = ${viewerId} and ${friendships.userLowId} = ${sosEvents.ownerId}))
    and not exists (select 1 from ${blockedUsers} where
      (${blockedUsers.blockerId} = ${viewerId} and ${blockedUsers.blockedId} = ${sosEvents.ownerId})
      or (${blockedUsers.blockedId} = ${viewerId} and ${blockedUsers.blockerId} = ${sosEvents.ownerId}))
  ))`;
}

const selection = {
  id: sosEvents.id, ownerId: sosEvents.ownerId, recipientIds: sosEvents.recipientIds,
  state: sosEvents.state, latitude: sosEvents.latitude, longitude: sosEvents.longitude,
  accuracy: sosEvents.accuracy, locationUpdatedAt: sosEvents.locationUpdatedAt,
  createdAt: sosEvents.createdAt, closedAt: sosEvents.closedAt,
  login: users.login, displayName: profiles.displayName, avatarUrl: profiles.avatarUrl,
};

export async function findSos(db: Database, viewerId: string, id: string) {
  const [row] = await db.select(selection).from(sosEvents)
    .innerJoin(users, eq(users.id, sosEvents.ownerId)).leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(sosEvents.id, id), visibleTo(viewerId))).limit(1);
  return row;
}

export async function listSos(db: Database, viewerId: string) {
  return db.select(selection).from(sosEvents)
    .innerJoin(users, eq(users.id, sosEvents.ownerId)).leftJoin(profiles, eq(profiles.userId, users.id))
    .where(visibleTo(viewerId)).orderBy(desc(sosEvents.createdAt), desc(sosEvents.id)).limit(30);
}

export async function closeSos(db: Database, ownerId: string, id: string, state: 'resolved' | 'cancelled'): Promise<boolean> {
  const rows = await db.update(sosEvents).set({ state, closedAt: new Date() })
    .where(and(eq(sosEvents.id, id), eq(sosEvents.ownerId, ownerId), eq(sosEvents.state, 'active')))
    .returning({ id: sosEvents.id });
  return rows.length === 1;
}
