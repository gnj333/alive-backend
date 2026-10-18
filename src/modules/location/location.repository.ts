import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';

import type { Database, DatabaseTransaction } from '../../db/client.js';
import { blockedUsers, friendships, groupMembers, groups, locationSharing, profiles, statuses, userLocations, users } from '../../db/schema.js';
import { statusVisibleTo } from '../statuses/status.repository.js';
import type { z } from 'zod';
import type { updateLocationSchema } from './location.schema.js';

type Coordinates = z.infer<typeof updateLocationSchema>;

export async function saveLocation(db: Database | DatabaseTransaction, userId: string, coordinates: Coordinates) {
  const { latitude, longitude, accuracy } = coordinates;
  const [row] = await db.insert(userLocations).values({ userId, latitude, longitude, accuracy })
    .onConflictDoUpdate({ target: userLocations.userId, set: { latitude, longitude, accuracy, updatedAt: new Date() } })
    .returning();
  if (!row) throw new Error('Location upsert did not return a row');
  return row;
}

export async function getSharing(db: Database, userId: string) {
  const [row] = await db.select({ mode: locationSharing.mode, revision: locationSharing.revision })
    .from(locationSharing).where(eq(locationSharing.userId, userId));
  return row ?? { mode: 'off' as const, revision: null };
}

export async function setSharing(db: Database | DatabaseTransaction, userId: string, mode: 'off' | 'foreground' | 'always') {
  const revision = crypto.randomUUID();
  const [row] = await db.insert(locationSharing).values({ userId, mode, revision })
    .onConflictDoUpdate({ target: locationSharing.userId, set: { mode, revision, updatedAt: new Date() } })
    .returning({ mode: locationSharing.mode, revision: locationSharing.revision });
  if (!row) throw new Error('Sharing update did not return a row');
  return row;
}

export async function lockSharingForSample(db: DatabaseTransaction, userId: string, input: Coordinates): Promise<boolean> {
  const [row] = await db.select({ userId: locationSharing.userId }).from(locationSharing)
    .where(and(eq(locationSharing.userId, userId), eq(locationSharing.revision, input.revision),
      input.source === 'background' ? eq(locationSharing.mode, 'always') : inArray(locationSharing.mode, ['foreground', 'always'])))
    .for('update');
  return !!row;
}

export async function removeLocation(db: Database | DatabaseTransaction, userId: string): Promise<void> {
  await db.delete(userLocations).where(eq(userLocations.userId, userId));
}

function locationVisibleTo(viewerId: string) {
  return or(
    eq(userLocations.userId, viewerId),
    sql`not exists (
      select 1 from ${blockedUsers}
      where (${blockedUsers.blockerId} = ${userLocations.userId} and ${blockedUsers.blockedId} = ${viewerId})
         or (${blockedUsers.blockerId} = ${viewerId} and ${blockedUsers.blockedId} = ${userLocations.userId})
    ) and exists (
      select 1 from ${groups}
      inner join ${groupMembers} on ${groupMembers.groupId} = ${groups.id}
      inner join ${friendships} on ${friendships.id} = ${groupMembers.friendshipId}
      where ${groups.ownerId} = ${userLocations.userId}
        and ${groups.showLocation} = true
        and ((${friendships.userLowId} = ${userLocations.userId} and ${friendships.userHighId} = ${viewerId})
          or (${friendships.userHighId} = ${userLocations.userId} and ${friendships.userLowId} = ${viewerId}))
    )`,
  );
}

export async function listVisibleLocationUserIds(db: Database, viewerId: string): Promise<string[]> {
  const rows = await db.select({ userId: userLocations.userId }).from(userLocations).where(locationVisibleTo(viewerId));
  return rows.map((row) => row.userId);
}

export async function listVisibleLocations(db: Database, viewerId: string) {
  const locations = await db.select({
    userId: userLocations.userId, latitude: userLocations.latitude, longitude: userLocations.longitude,
    accuracy: userLocations.accuracy, updatedAt: userLocations.updatedAt,
    login: users.login, displayName: profiles.displayName, avatarUrl: profiles.avatarUrl,
  }).from(userLocations)
    .innerJoin(users, eq(users.id, userLocations.userId))
    .leftJoin(profiles, eq(profiles.userId, userLocations.userId))
    .where(locationVisibleTo(viewerId)).orderBy(userLocations.userId);
  if (locations.length === 0) return [];
  const visibleStatuses = await db.select({
    ownerId: statuses.ownerId, text: statuses.text, emoji: statuses.emoji,
    activityType: statuses.activityType,
  }).from(statuses).where(sql`${inArray(statuses.ownerId, locations.map((item) => item.userId))} and ${statusVisibleTo(viewerId)}`)
    .orderBy(desc(statuses.createdAt), desc(statuses.id));
  const latest = new Map<string, typeof visibleStatuses[number]>();
  for (const status of visibleStatuses) if (!latest.has(status.ownerId)) latest.set(status.ownerId, status);
  return locations.map((location) => ({
    ...location,
    status: latest.has(location.userId) ? {
      text: latest.get(location.userId)?.text ?? null,
      emoji: latest.get(location.userId)?.emoji ?? null,
      activityType: latest.get(location.userId)?.activityType ?? null,
    } : null,
  }));
}
