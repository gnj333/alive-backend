import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { isEitherUserBlocked, userExists } from '../friends/friend.repository.js';
import type { MediaStorage } from '../media/media.storage.js';
import { userNotFound } from '../users/user.errors.js';
import {
  invalidStatusImage,
  invalidStatusVisibility,
  statusContentRequired,
  statusNotFound,
} from './status.errors.js';
import {
  areGroupsOwnedBy,
  deleteOwnedStatus,
  findOwnedStatus,
  findVisibleStatus,
  insertStatusTransaction,
  listStatusVisibilityGroupIds,
  listVisibleUserStatuses,
  updateStatusTransaction,
  type StatusRecord,
} from './status.repository.js';
import type { CreateStatusInput, Status, StatusImageInput, UpdateStatusInput } from './status.types.js';

const imageExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function validateImage(image: StatusImageInput): string {
  const extension = imageExtensions[image.contentType];
  if (!extension || image.body.length === 0 || image.body.length > 5 * 1024 * 1024) {
    throw invalidStatusImage();
  }
  return extension;
}

function hasContent(input: {
  text: string | null;
  emoji: string | null;
  mood: string | null;
  activityType: string | null;
  hasImage: boolean;
}): boolean {
  return Boolean(input.text || input.emoji || input.mood || input.activityType || input.hasImage);
}

function imageContentType(value: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (value === 'image/jpeg' || value === 'image/png' || value === 'image/webp') {
    return value;
  }
  throw new Error('Status media has an unsupported stored content type');
}

function toStatus(record: StatusRecord, visibilityGroupIds: string[] | null): Status {
  return {
    id: record.id,
    ownerId: record.ownerId,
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
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

async function ownerVisibility(db: Database, record: StatusRecord, actorId: string): Promise<string[] | null> {
  if (record.ownerId !== actorId) {
    return null;
  }
  return (await listStatusVisibilityGroupIds(db, [record.id])).get(record.id) ?? [];
}

async function uploadImage(
  storage: MediaStorage,
  ownerId: string,
  image: StatusImageInput,
): Promise<{ id: string; storageKey: string; contentType: string; size: number }> {
  const extension = validateImage(image);
  const storageKey = `statuses/${ownerId}/${randomUUID()}.${extension}`;
  await storage.put(storageKey, image.body, image.contentType);
  return {
    id: randomUUID(),
    storageKey,
    contentType: image.contentType,
    size: image.body.length,
  };
}

export async function createStatus(params: {
  db: Database;
  storage: MediaStorage;
  actorId: string;
  input: CreateStatusInput;
  image?: StatusImageInput;
}): Promise<Status> {
  if (!hasContent({
    text: params.input.text ?? null,
    emoji: params.input.emoji ?? null,
    mood: params.input.mood ?? null,
    activityType: params.input.activityType ?? null,
    hasImage: Boolean(params.image),
  })) {
    throw statusContentRequired();
  }
  if (!(await areGroupsOwnedBy(params.db, params.input.visibilityGroupIds, params.actorId))) {
    throw invalidStatusVisibility();
  }

  const media = params.image ? await uploadImage(params.storage, params.actorId, params.image) : undefined;
  const statusId = randomUUID();
  try {
    await insertStatusTransaction(params.db, {
      id: statusId,
      ownerId: params.actorId,
      input: params.input,
      visibilityIds: params.input.visibilityGroupIds.map((groupId) => ({ id: randomUUID(), groupId })),
      ...(media ? { media } : {}),
    });
  } catch (error) {
    if (media) {
      await params.storage.remove(media.storageKey).catch(() => undefined);
    }
    throw error;
  }
  return getStatus(params.db, params.actorId, statusId);
}

export async function getStatus(db: Database, actorId: string, statusId: string): Promise<Status> {
  const record = await findVisibleStatus(db, statusId, actorId);
  if (!record) {
    throw statusNotFound();
  }
  return toStatus(record, await ownerVisibility(db, record, actorId));
}

export async function getUserStatuses(
  db: Database,
  actorId: string,
  ownerId: string,
): Promise<{ items: Status[] }> {
  if (!(await userExists(db, ownerId)) || (actorId !== ownerId && await isEitherUserBlocked(db, actorId, ownerId))) {
    throw userNotFound();
  }
  const records = await listVisibleUserStatuses(db, ownerId, actorId);
  const visibility = actorId === ownerId
    ? await listStatusVisibilityGroupIds(db, records.map((record) => record.id))
    : new Map<string, string[]>();
  return {
    items: records.map((record) => toStatus(
      record,
      actorId === ownerId ? visibility.get(record.id) ?? [] : null,
    )),
  };
}

export async function updateStatus(params: {
  db: Database;
  storage: MediaStorage;
  actorId: string;
  statusId: string;
  input: UpdateStatusInput;
  image?: StatusImageInput;
}): Promise<Status> {
  const current = await findOwnedStatus(params.db, params.statusId, params.actorId);
  if (!current) {
    throw statusNotFound();
  }
  const imageAction = params.input.imageAction ?? 'retain';
  if ((imageAction === 'replace') !== Boolean(params.image)) {
    throw invalidStatusImage();
  }
  if (params.input.visibilityGroupIds !== undefined
    && !(await areGroupsOwnedBy(params.db, params.input.visibilityGroupIds, params.actorId))) {
    throw invalidStatusVisibility();
  }
  if (!hasContent({
    text: params.input.text !== undefined ? params.input.text : current.text,
    emoji: params.input.emoji !== undefined ? params.input.emoji : current.emoji,
    mood: params.input.mood !== undefined ? params.input.mood : current.mood,
    activityType: params.input.activityType !== undefined ? params.input.activityType : current.activityType,
    hasImage: imageAction === 'replace' || (imageAction === 'retain' && current.mediaKey !== null),
  })) {
    throw statusContentRequired();
  }

  const media = params.image ? await uploadImage(params.storage, params.actorId, params.image) : undefined;
  try {
    const updated = await updateStatusTransaction(params.db, {
      statusId: params.statusId,
      ownerId: params.actorId,
      input: { ...params.input, imageAction },
      ...(params.input.visibilityGroupIds !== undefined
        ? { visibilityIds: params.input.visibilityGroupIds.map((groupId) => ({ id: randomUUID(), groupId })) }
        : {}),
      ...(media ? { media } : {}),
    });
    if (!updated) {
      throw statusNotFound();
    }
  } catch (error) {
    if (media) {
      await params.storage.remove(media.storageKey).catch(() => undefined);
    }
    throw error;
  }
  if (current.mediaKey && imageAction !== 'retain') {
    await params.storage.remove(current.mediaKey).catch(() => undefined);
  }
  return getStatus(params.db, params.actorId, params.statusId);
}

export async function removeStatus(params: {
  db: Database;
  storage: MediaStorage;
  actorId: string;
  statusId: string;
}): Promise<void> {
  const current = await findOwnedStatus(params.db, params.statusId, params.actorId);
  if (!current || !(await deleteOwnedStatus(params.db, params.statusId, params.actorId))) {
    throw statusNotFound();
  }
  if (current.mediaKey) {
    await params.storage.remove(current.mediaKey).catch(() => undefined);
  }
}

export async function getStatusImage(params: {
  db: Database;
  storage: MediaStorage;
  actorId: string;
  statusId: string;
}): Promise<{ body: Buffer; contentType: string }> {
  const record = await findVisibleStatus(params.db, params.statusId, params.actorId);
  if (!record?.mediaKey || !record.mediaContentType) {
    throw statusNotFound();
  }
  const object = await params.storage.get(record.mediaKey);
  return { body: object.body, contentType: record.mediaContentType };
}
