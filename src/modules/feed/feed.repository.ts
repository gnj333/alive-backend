import { desc, eq, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { profiles, statusComments, statusMedia, statusReactions, statuses, users } from '../../db/schema.js';
import { commentVisibleTo } from '../comments/comment.repository.js';
import { reactionVisibleTo } from '../reactions/reaction.repository.js';
import type { ReactionType } from '../reactions/reaction.types.js';
import { statusVisibleTo, type StatusRecord } from '../statuses/status.repository.js';

export type FeedRecord = StatusRecord & {
  authorLogin: string;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  reactionCount: number;
  viewerReaction: ReactionType | null;
  commentCount: number;
};

export async function listVisibleFeedStatuses(
  db: Database,
  params: { actorId: string; limit: number; offset: number },
): Promise<FeedRecord[]> {
  return db
    .select({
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
      authorLogin: users.login,
      authorDisplayName: profiles.displayName,
      authorAvatarUrl: profiles.avatarUrl,
      reactionCount: sql<number>`(
        select count(*)::int
        from ${statusReactions}
        where ${statusReactions.statusId} = ${statuses.id}
          and ${reactionVisibleTo(params.actorId)}
      )`,
      viewerReaction: sql<ReactionType | null>`(
        select ${statusReactions.type}
        from ${statusReactions}
        where ${statusReactions.statusId} = ${statuses.id}
          and ${statusReactions.userId} = ${params.actorId}
        limit 1
      )`,
      commentCount: sql<number>`(
        select count(*)::int
        from ${statusComments}
        where ${statusComments.statusId} = ${statuses.id}
          and ${commentVisibleTo(params.actorId)}
      )`,
    })
    .from(statuses)
    .innerJoin(users, eq(users.id, statuses.ownerId))
    .leftJoin(profiles, eq(profiles.userId, statuses.ownerId))
    .leftJoin(statusMedia, eq(statusMedia.statusId, statuses.id))
    .where(statusVisibleTo(params.actorId))
    .orderBy(desc(statuses.createdAt), desc(statuses.id))
    .limit(params.limit)
    .offset(params.offset);
}
