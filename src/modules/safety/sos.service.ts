import { randomUUID } from 'node:crypto';
import type { Database } from '../../db/client.js';
import { AppError } from '../../shared/errors/app-error.js';
import { closeSos, familyRecipients, findSos, insertSos, listSos } from './sos.repository.js';

type SosRow = NonNullable<Awaited<ReturnType<typeof findSos>>>;
const missing = () => new AppError(404, 'SOS_NOT_FOUND', 'SOS не найден');

function present(row: SosRow) {
  return { id: row.id, owner: { id: row.ownerId, login: row.login, displayName: row.displayName, avatarUrl: row.avatarUrl },
    state: row.state, recipientCount: row.recipientIds.length,
    createdAt: row.createdAt.toISOString(), closedAt: row.closedAt?.toISOString() ?? null,
    location: row.latitude !== null && row.longitude !== null && row.locationUpdatedAt ? {
      latitude: row.latitude, longitude: row.longitude, accuracy: row.accuracy, updatedAt: row.locationUpdatedAt.toISOString(),
    } : null };
}

export async function sendSos(db: Database, ownerId: string) {
  const recipients = await familyRecipients(db, ownerId);
  if (!recipients.length) throw new AppError(409, 'SOS_NO_RECIPIENTS', 'Добавьте друзей в группу «Семья», чтобы отправить SOS');
  const id = randomUUID();
  await insertSos(db, id, ownerId, recipients);
  return { event: await getSos(db, ownerId, id), recipients };
}

export async function getSos(db: Database, viewerId: string, id: string) {
  const row = await findSos(db, viewerId, id);
  if (!row) throw missing();
  return present(row);
}

export async function getSosList(db: Database, viewerId: string) {
  return { items: (await listSos(db, viewerId)).map(present) };
}

export async function finishSos(db: Database, ownerId: string, id: string, state: 'resolved' | 'cancelled') {
  const row = await findSos(db, ownerId, id);
  if (!row || row.ownerId !== ownerId) throw missing();
  if (!(await closeSos(db, ownerId, id, state))) throw new AppError(409, 'SOS_CLOSED', 'SOS уже завершён');
  return { event: await getSos(db, ownerId, id), recipients: row.recipientIds };
}
