import type { z } from 'zod';

import type { Database } from '../../db/client.js';
import { listStatusVisibilityGroupIds } from '../statuses/status.repository.js';
import { listVisibleFeedStatuses, type FeedRecord } from './feed.repository.js';
import type { feedQuerySchema, feedResponseSchema } from './feed.schema.js';

type FeedQuery = z.infer<typeof feedQuerySchema>;
type FeedResponse = z.infer<typeof feedResponseSchema>;

function imageContentType(value: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (value === 'image/jpeg' || value === 'image/png' || value === 'image/webp') {
    return value;
  }
  throw new Error('Status media has an unsupported stored content type');
}

function toFeedItem(record: FeedRecord, visibilityGroupIds: string[] | null): FeedResponse['items'][number] {
  return {
    id: record.id,
    ownerId: record.ownerId,
    author: {
      id: record.ownerId,
      login: record.authorLogin,
      displayName: record.authorDisplayName,
      avatarUrl: record.authorAvatarUrl,
    },
    text: record.text,
    emoji: record.emoji,
    mood: record.mood,
    activityType: record.activityType,
    image: record.mediaContentType && record.mediaSize
      ? {
          url: `/statuses/${record.id}/image`,
          contentType: imageContentType(record.mediaContentType),
          size: record.mediaSize,
        }
      : null,
    visibilityGroupIds,
    reactionCount: record.reactionCount,
    viewerReaction: record.viewerReaction,
    commentCount: record.commentCount,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function getFeed(db: Database, actorId: string, query: FeedQuery): Promise<FeedResponse> {
  const records = await listVisibleFeedStatuses(db, {
    actorId,
    limit: query.limit + 1,
    offset: query.offset,
  });
  const page = records.slice(0, query.limit);
  const ownStatusIds = page.filter((record) => record.ownerId === actorId).map((record) => record.id);
  const visibility = await listStatusVisibilityGroupIds(db, ownStatusIds);

  return {
    items: page.map((record) => toFeedItem(
      record,
      record.ownerId === actorId ? visibility.get(record.id) ?? [] : null,
    )),
    limit: query.limit,
    offset: query.offset,
    nextOffset: records.length > query.limit ? query.offset + query.limit : null,
  };
}
