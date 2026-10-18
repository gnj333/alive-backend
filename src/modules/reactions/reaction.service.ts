import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { statusNotFound } from '../statuses/status.errors.js';
import { findVisibleStatus } from '../statuses/status.repository.js';
import {
  deleteStatusReaction,
  getStatusReactionSummary,
  listStatusReactions,
  upsertStatusReaction,
} from './reaction.repository.js';
import type { ReactionList, ReactionSummary, SetReactionInput } from './reaction.types.js';

async function requireVisibleStatus(db: Database, statusId: string, actorId: string): Promise<void> {
  if (!(await findVisibleStatus(db, statusId, actorId))) {
    throw statusNotFound();
  }
}

async function reactionSummary(db: Database, statusId: string, actorId: string): Promise<ReactionSummary> {
  const summary = await getStatusReactionSummary(db, statusId, actorId);
  return { statusId, ...summary };
}

export async function setStatusReaction(params: {
  db: Database;
  actorId: string;
  statusId: string;
  input: SetReactionInput;
}): Promise<ReactionSummary> {
  await requireVisibleStatus(params.db, params.statusId, params.actorId);
  await upsertStatusReaction(params.db, {
    id: randomUUID(),
    statusId: params.statusId,
    userId: params.actorId,
    type: params.input.type,
  });
  return reactionSummary(params.db, params.statusId, params.actorId);
}

export async function removeStatusReaction(params: {
  db: Database;
  actorId: string;
  statusId: string;
}): Promise<ReactionSummary> {
  await requireVisibleStatus(params.db, params.statusId, params.actorId);
  await deleteStatusReaction(params.db, params.statusId, params.actorId);
  return reactionSummary(params.db, params.statusId, params.actorId);
}

export async function getStatusReactions(params: {
  db: Database;
  actorId: string;
  statusId: string;
}): Promise<ReactionList> {
  await requireVisibleStatus(params.db, params.statusId, params.actorId);
  const records = await listStatusReactions(params.db, params.statusId, params.actorId);
  const viewerReaction = records.find((record) => record.userId === params.actorId)?.type ?? null;
  return {
    statusId: params.statusId,
    reactionCount: records.length,
    viewerReaction,
    items: records.map((record) => ({
      id: record.id,
      type: record.type,
      user: {
        id: record.userId,
        login: record.userLogin,
        displayName: record.userDisplayName,
        avatarUrl: record.userAvatarUrl,
      },
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    })),
  };
}
