import { randomUUID } from 'node:crypto';
import type { Database } from '../../db/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { listVisibleLocations } from '../location/location.repository.js';
import { eligibleObservers, findSafeWalk, finishOwnedSafeWalk, getObserverIds, insertSafeWalk, listObserverIds, listSafeWalks, ownerHasLocation } from './safe-walk.repository.js';

const notFound = () => new AppError(404, 'SAFE_WALK_NOT_FOUND', 'Safe Walk не найден');

type WalkRow = NonNullable<Awaited<ReturnType<typeof findSafeWalk>>>;

function toResponse(viewerId: string, row: WalkRow, observers: string[], location: Awaited<ReturnType<typeof listVisibleLocations>>[number] | undefined) {
  return {
    id: row.id,
    owner: { id: row.ownerId, login: row.login, displayName: row.displayName, avatarUrl: row.avatarUrl },
    observerIds: viewerId === row.ownerId ? observers : [viewerId],
    startedAt: row.startedAt.toISOString(), finishedAt: row.finishedAt?.toISOString() ?? null,
    location: location ? { latitude: location.latitude, longitude: location.longitude, accuracy: location.accuracy, updatedAt: location.updatedAt.toISOString() } : null,
  };
}

export async function startSafeWalk(db: Database, actorId: string, observerIds: string[]) {
  if (!(await ownerHasLocation(db, actorId))) throw new AppError(409, 'LOCATION_REQUIRED', 'Включите передачу геолокации перед прогулкой');
  if (!(await eligibleObservers(db, actorId, observerIds))) throw new AppError(409, 'INVALID_OBSERVERS', 'Выберите друзей с доступом к вашей геолокации');
  const id = randomUUID();
  if (!(await insertSafeWalk(db, actorId, observerIds, id))) throw new AppError(409, 'SAFE_WALK_ACTIVE', 'Сначала завершите текущую прогулку');
  return getSafeWalk(db, actorId, id);
}

export async function getSafeWalk(db: Database, actorId: string, id: string) {
  const row = await findSafeWalk(db, actorId, id);
  if (!row) throw notFound();
  const [observers, locations] = await Promise.all([getObserverIds(db, id), listVisibleLocations(db, actorId)]);
  return toResponse(actorId, row, observers, locations.find((item) => item.userId === row.ownerId));
}

export async function getSafeWalks(db: Database, actorId: string) {
  const rows = await listSafeWalks(db, actorId);
  const [observers, locations] = await Promise.all([listObserverIds(db, rows.map((row) => row.id)), listVisibleLocations(db, actorId)]);
  const byOwner = new Map(locations.map((item) => [item.userId, item]));
  return { items: rows.map((row) => toResponse(actorId, row, observers.get(row.id) ?? [], byOwner.get(row.ownerId))) };
}

export async function finishSafeWalk(db: Database, actorId: string, id: string) {
  const row = await findSafeWalk(db, actorId, id);
  if (!row || row.ownerId !== actorId) throw notFound();
  if (!(await finishOwnedSafeWalk(db, actorId, id))) throw new AppError(409, 'SAFE_WALK_FINISHED', 'Прогулка уже завершена');
  return getSafeWalk(db, actorId, id);
}
