import { and, asc, eq, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { blockedUsers, profiles, statusComments, users } from '../../db/schema.js';

export type CommentRecord = {
  id: string;
  text: string;
  userId: string;
  userLogin: string;
  userDisplayName: string | null;
  userAvatarUrl: string | null;
  createdAt: Date;
};

export function commentVisibleTo(viewerId: string) {
  return sql`not exists (
    select 1
    from ${blockedUsers}
    where (${blockedUsers.blockerId} = ${statusComments.userId} and ${blockedUsers.blockedId} = ${viewerId})
       or (${blockedUsers.blockerId} = ${viewerId} and ${blockedUsers.blockedId} = ${statusComments.userId})
  )`;
}

export async function insertStatusComment(
  db: Database,
  params: { id: string; statusId: string; userId: string; text: string },
): Promise<void> {
  await db.insert(statusComments).values(params);
}

export async function findVisibleStatusComment(
  db: Database,
  commentId: string,
  statusId: string,
  viewerId: string,
): Promise<CommentRecord | undefined> {
  const [record] = await commentQuery(db)
    .where(and(
      eq(statusComments.id, commentId),
      eq(statusComments.statusId, statusId),
      commentVisibleTo(viewerId),
    ))
    .limit(1);
  return record;
}

export async function deleteOwnedStatusComment(
  db: Database,
  commentId: string,
  statusId: string,
  userId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(statusComments)
    .where(and(
      eq(statusComments.id, commentId),
      eq(statusComments.statusId, statusId),
      eq(statusComments.userId, userId),
    ))
    .returning({ id: statusComments.id });
  return deleted.length === 1;
}

export async function countVisibleStatusComments(
  db: Database,
  statusId: string,
  viewerId: string,
): Promise<number> {
  const [summary] = await db
    .select({ commentCount: sql<number>`count(*)::int` })
    .from(statusComments)
    .where(and(eq(statusComments.statusId, statusId), commentVisibleTo(viewerId)));
  return summary?.commentCount ?? 0;
}

export async function listStatusComments(
  db: Database,
  statusId: string,
  viewerId: string,
): Promise<CommentRecord[]> {
  return commentQuery(db)
    .where(and(eq(statusComments.statusId, statusId), commentVisibleTo(viewerId)))
    .orderBy(asc(statusComments.createdAt), asc(statusComments.id));
}

function commentQuery(db: Database) {
  return db
    .select({
      id: statusComments.id,
      text: statusComments.text,
      userId: users.id,
      userLogin: users.login,
      userDisplayName: profiles.displayName,
      userAvatarUrl: profiles.avatarUrl,
      createdAt: statusComments.createdAt,
    })
    .from(statusComments)
    .innerJoin(users, eq(users.id, statusComments.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id));
}
