import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import {
  blockedUsers,
  friendships,
  groupMembers,
  groups,
  statusMedia,
  statuses,
  statusVisibility,
} from '../../db/schema.js';
import type { CreateStatusInput, StatusActivityType, UpdateStatusInput } from './status.types.js';

export type StatusRecord = {
  id: string;
  ownerId: string;
  text: string | null;
  emoji: string | null;
  mood: string | null;
  activityType: StatusActivityType | null;
  mediaKey: string | null;
  mediaContentType: string | null;
  mediaSize: number | null;
  createdAt: Date;
  updatedAt: Date;
};

type MediaWrite = {
  id: string;
  storageKey: string;
  contentType: string;
  size: number;
};

const statusSelection = {
  id: statuses.id,
  ownerId: statuses.ownerId,
  text: statuses.text,
  emoji: statuses.emoji,
  mood: statuses.mood,
  activityType: statuses.activityType,
  mediaKey: statusMedia.storageKey,
  mediaContentType: statusMedia.contentType,
  mediaSize: statusMedia.size,
  createdAt: statuses.createdAt,
  updatedAt: statuses.updatedAt,
};

export function statusVisibleTo(actorId: string) {
  return or(
    eq(statuses.ownerId, actorId),
    sql`not exists (
      select 1
      from ${blockedUsers}
      where (${blockedUsers.blockerId} = ${statuses.ownerId} and ${blockedUsers.blockedId} = ${actorId})
         or (${blockedUsers.blockerId} = ${actorId} and ${blockedUsers.blockedId} = ${statuses.ownerId})
    ) and exists (
      select 1
      from ${statusVisibility}
      inner join ${groups} on ${groups.id} = ${statusVisibility.groupId}
      inner join ${groupMembers} on ${groupMembers.groupId} = ${groups.id}
      inner join ${friendships} on ${friendships.id} = ${groupMembers.friendshipId}
      where ${statusVisibility.statusId} = ${statuses.id}
        and ${groups.ownerId} = ${statuses.ownerId}
        and ${groups.showStatus} = true
        and (
          (${friendships.userLowId} = ${statuses.ownerId} and ${friendships.userHighId} = ${actorId})
          or (${friendships.userHighId} = ${statuses.ownerId} and ${friendships.userLowId} = ${actorId})
        )
    )`,
  );
}

function statusQuery(db: Database) {
  return db
    .select(statusSelection)
    .from(statuses)
    .leftJoin(statusMedia, eq(statusMedia.statusId, statuses.id));
}

export async function findVisibleStatus(
  db: Database,
  statusId: string,
  actorId: string,
): Promise<StatusRecord | undefined> {
  const [record] = await statusQuery(db)
    .where(and(eq(statuses.id, statusId), statusVisibleTo(actorId)))
    .limit(1);
  return record;
}

export async function findOwnedStatus(
  db: Database,
  statusId: string,
  ownerId: string,
): Promise<StatusRecord | undefined> {
  const [record] = await statusQuery(db)
    .where(and(eq(statuses.id, statusId), eq(statuses.ownerId, ownerId)))
    .limit(1);
  return record;
}

export async function listVisibleUserStatuses(
  db: Database,
  ownerId: string,
  actorId: string,
): Promise<StatusRecord[]> {
  return statusQuery(db)
    .where(and(eq(statuses.ownerId, ownerId), statusVisibleTo(actorId)))
    .orderBy(desc(statuses.createdAt), desc(statuses.id));
}

export async function listStatusVisibilityGroupIds(
  db: Database,
  statusIds: string[],
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (statusIds.length === 0) {
    return result;
  }
  const rows = await db
    .select({ statusId: statusVisibility.statusId, groupId: statusVisibility.groupId })
    .from(statusVisibility)
    .where(inArray(statusVisibility.statusId, statusIds));
  for (const row of rows) {
    result.set(row.statusId, [...(result.get(row.statusId) ?? []), row.groupId]);
  }
  return result;
}

export async function areGroupsOwnedBy(
  db: Database,
  groupIds: string[],
  ownerId: string,
): Promise<boolean> {
  if (groupIds.length === 0) {
    return true;
  }
  const rows = await db
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.ownerId, ownerId), inArray(groups.id, groupIds)));
  return rows.length === groupIds.length;
}

export async function insertStatusTransaction(
  db: Database,
  params: {
    id: string;
    ownerId: string;
    input: CreateStatusInput;
    visibilityIds: { id: string; groupId: string }[];
    media?: MediaWrite;
  },
): Promise<void> {
  await db.transaction(async (transaction) => {
    await transaction.insert(statuses).values({
      id: params.id,
      ownerId: params.ownerId,
      text: params.input.text ?? null,
      emoji: params.input.emoji ?? null,
      mood: params.input.mood ?? null,
      activityType: params.input.activityType ?? null,
    });
    if (params.visibilityIds.length > 0) {
      await transaction.insert(statusVisibility).values(params.visibilityIds.map((visibility) => ({
        ...visibility,
        statusId: params.id,
      })));
    }
    if (params.media) {
      await transaction.insert(statusMedia).values({ ...params.media, statusId: params.id });
    }
  });
}

export async function updateStatusTransaction(
  db: Database,
  params: {
    statusId: string;
    ownerId: string;
    input: UpdateStatusInput;
    visibilityIds?: { id: string; groupId: string }[];
    media?: MediaWrite;
  },
): Promise<boolean> {
  return db.transaction(async (transaction) => {
    const changes = {
      ...(params.input.text !== undefined ? { text: params.input.text } : {}),
      ...(params.input.emoji !== undefined ? { emoji: params.input.emoji } : {}),
      ...(params.input.mood !== undefined ? { mood: params.input.mood } : {}),
      ...(params.input.activityType !== undefined ? { activityType: params.input.activityType } : {}),
      updatedAt: new Date(),
    };
    const updated = await transaction
      .update(statuses)
      .set(changes)
      .where(and(eq(statuses.id, params.statusId), eq(statuses.ownerId, params.ownerId)))
      .returning({ id: statuses.id });
    if (updated.length !== 1) {
      return false;
    }

    if (params.visibilityIds) {
      await transaction.delete(statusVisibility).where(eq(statusVisibility.statusId, params.statusId));
      if (params.visibilityIds.length > 0) {
        await transaction.insert(statusVisibility).values(params.visibilityIds.map((visibility) => ({
          ...visibility,
          statusId: params.statusId,
        })));
      }
    }

    if (params.input.imageAction === 'remove' || params.input.imageAction === 'replace') {
      await transaction.delete(statusMedia).where(eq(statusMedia.statusId, params.statusId));
    }
    if (params.media) {
      await transaction.insert(statusMedia).values({ ...params.media, statusId: params.statusId });
    }
    return true;
  });
}

export async function deleteOwnedStatus(
  db: Database,
  statusId: string,
  ownerId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(statuses)
    .where(and(eq(statuses.id, statusId), eq(statuses.ownerId, ownerId)))
    .returning({ id: statuses.id });
  return deleted.length === 1;
}
