import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { statusNotFound } from '../statuses/status.errors.js';
import { findOwnedStatus, findVisibleStatus } from '../statuses/status.repository.js';
import { insertStatusView, listStatusViews } from './view.repository.js';

export async function recordStatusView(params: { db: Database; statusId: string; actorId: string }) {
  const status = await findVisibleStatus(params.db, params.statusId, params.actorId);
  if (!status) throw statusNotFound();
  // An author's own opens do not count as someone viewing their status.
  if (status.ownerId !== params.actorId) {
    await insertStatusView(params.db, { id: randomUUID(), statusId: params.statusId, userId: params.actorId });
  }
  return { statusId: params.statusId, success: true as const };
}

export async function getStatusViews(params: { db: Database; statusId: string; actorId: string }) {
  if (!await findOwnedStatus(params.db, params.statusId, params.actorId)) throw statusNotFound();
  const records = await listStatusViews(params.db, params.statusId, params.actorId);
  return {
    statusId: params.statusId,
    viewCount: records.length,
    items: records.map((record) => ({
      id: record.id,
      user: {
        id: record.userId,
        login: record.login,
        displayName: record.displayName,
        avatarUrl: record.avatarUrl,
      },
      createdAt: record.createdAt.toISOString(),
    })),
  };
}
