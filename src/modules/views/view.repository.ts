import { and, desc, eq, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { blockedUsers, profiles, statuses, statusViews, users } from '../../db/schema.js';
import { statusVisibleTo } from '../statuses/status.repository.js';

export async function insertStatusView(db: Database, params: {
  id: string; statusId: string; userId: string;
}): Promise<void> {
  // Check visibility in the INSERT statement so a revoked grant cannot create a new view.
  await db.insert(statusViews).select(
    db.select({
      id: sql<string>`${params.id}`.as('id'),
      statusId: statuses.id,
      userId: sql<string>`${params.userId}`.as('user_id'),
      createdAt: sql<Date>`now()`.as('created_at'),
    }).from(statuses).where(and(
      eq(statuses.id, params.statusId),
      statusVisibleTo(params.userId),
    )),
  ).onConflictDoNothing({ target: [statusViews.statusId, statusViews.userId] });
}

export async function listStatusViews(db: Database, statusId: string, ownerId: string) {
  return db.select({
    id: statusViews.id,
    userId: users.id,
    login: users.login,
    displayName: profiles.displayName,
    avatarUrl: profiles.avatarUrl,
    createdAt: statusViews.createdAt,
  }).from(statusViews)
    .innerJoin(users, eq(users.id, statusViews.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(statusViews.statusId, statusId), sql`not exists (
      select 1 from ${blockedUsers}
      where (${blockedUsers.blockerId} = ${statusViews.userId} and ${blockedUsers.blockedId} = ${ownerId})
         or (${blockedUsers.blockerId} = ${ownerId} and ${blockedUsers.blockedId} = ${statusViews.userId})
    )`))
    .orderBy(desc(statusViews.createdAt), desc(statusViews.id));
}
