import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { statusNotFound } from '../statuses/status.errors.js';
import { findVisibleStatus } from '../statuses/status.repository.js';
import { commentNotFound } from './comment.errors.js';
import {
  countVisibleStatusComments,
  deleteOwnedStatusComment,
  findVisibleStatusComment,
  insertStatusComment,
  listStatusComments,
  type CommentRecord,
} from './comment.repository.js';
import type { Comment, CommentList, CommentSummary, CreateCommentInput, CreatedComment } from './comment.types.js';

async function requireVisibleStatus(db: Database, statusId: string, actorId: string): Promise<void> {
  if (!(await findVisibleStatus(db, statusId, actorId))) {
    throw statusNotFound();
  }
}

function toComment(record: CommentRecord): Comment {
  return {
    id: record.id,
    text: record.text,
    user: {
      id: record.userId,
      login: record.userLogin,
      displayName: record.userDisplayName,
      avatarUrl: record.userAvatarUrl,
    },
    createdAt: record.createdAt.toISOString(),
  };
}

export async function createStatusComment(params: {
  db: Database;
  actorId: string;
  statusId: string;
  input: CreateCommentInput;
}): Promise<CreatedComment> {
  await requireVisibleStatus(params.db, params.statusId, params.actorId);
  const commentId = randomUUID();
  await insertStatusComment(params.db, {
    id: commentId,
    statusId: params.statusId,
    userId: params.actorId,
    text: params.input.text,
  });
  const comment = await findVisibleStatusComment(params.db, commentId, params.statusId, params.actorId);
  if (!comment) {
    throw commentNotFound();
  }
  return {
    statusId: params.statusId,
    commentCount: await countVisibleStatusComments(params.db, params.statusId, params.actorId),
    comment: toComment(comment),
  };
}

export async function getStatusComments(params: {
  db: Database;
  actorId: string;
  statusId: string;
}): Promise<CommentList> {
  await requireVisibleStatus(params.db, params.statusId, params.actorId);
  const records = await listStatusComments(params.db, params.statusId, params.actorId);
  return {
    statusId: params.statusId,
    commentCount: records.length,
    items: records.map(toComment),
  };
}

export async function removeStatusComment(params: {
  db: Database;
  actorId: string;
  statusId: string;
  commentId: string;
}): Promise<CommentSummary> {
  await requireVisibleStatus(params.db, params.statusId, params.actorId);
  if (!await deleteOwnedStatusComment(params.db, params.commentId, params.statusId, params.actorId)) {
    throw commentNotFound();
  }
  return {
    statusId: params.statusId,
    commentCount: await countVisibleStatusComments(params.db, params.statusId, params.actorId),
  };
}
