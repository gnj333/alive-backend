import { and, desc, eq, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { blockedUsers, profiles, statusReactions, users } from '../../db/schema.js';
import type { ReactionType } from './reaction.types.js';

export type ReactionRecord = {
  id: string;
  type: ReactionType;
  userId: string;
  userLogin: string;
  userDisplayName: string | null;
  userAvatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export function reactionVisibleTo(viewerId: string) {
  return sql`not exists (
    select 1
    from ${blockedUsers}
    where (${blockedUsers.blockerId} = ${statusReactions.userId} and ${blockedUsers.blockedId} = ${viewerId})
       or (${blockedUsers.blockerId} = ${viewerId} and ${blockedUsers.blockedId} = ${statusReactions.userId})
  )`;
}

export async function upsertStatusReaction(
  db: Database,
  params: { id: string; statusId: string; userId: string; type: ReactionType },
): Promise<void> {
  await db
    .insert(statusReactions)
    .values(params)
    .onConflictDoUpdate({
      target: [statusReactions.statusId, statusReactions.userId],
      set: { type: params.type, updatedAt: new Date() },
    });
}

export async function deleteStatusReaction(db: Database, statusId: string, userId: string): Promise<boolean> {
  const deleted = await db
    .delete(statusReactions)
    .where(and(eq(statusReactions.statusId, statusId), eq(statusReactions.userId, userId)))
    .returning({ id: statusReactions.id });
  return deleted.length === 1;
}

export async function getStatusReactionSummary(
  db: Database,
  statusId: string,
  viewerId: string,
): Promise<{ reactionCount: number; viewerReaction: ReactionType | null }> {
  const [summary] = await db
    .select({
      reactionCount: sql<number>`count(*)::int`,
      viewerReaction: sql<ReactionType | null>`max(${statusReactions.type}::text) filter (
        where ${statusReactions.userId} = ${viewerId}
      )`,
    })
    .from(statusReactions)
    .where(and(eq(statusReactions.statusId, statusId), reactionVisibleTo(viewerId)));
  return {
    reactionCount: summary?.reactionCount ?? 0,
    viewerReaction: summary?.viewerReaction ?? null,
  };
}

export async function listStatusReactions(db: Database, statusId: string, viewerId: string): Promise<ReactionRecord[]> {
  return db
    .select({
      id: statusReactions.id,
      type: statusReactions.type,
      userId: users.id,
      userLogin: users.login,
      userDisplayName: profiles.displayName,
      userAvatarUrl: profiles.avatarUrl,
      createdAt: statusReactions.createdAt,
      updatedAt: statusReactions.updatedAt,
    })
    .from(statusReactions)
    .innerJoin(users, eq(users.id, statusReactions.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(statusReactions.statusId, statusId), reactionVisibleTo(viewerId)))
    .orderBy(desc(statusReactions.updatedAt), desc(statusReactions.id));
}
