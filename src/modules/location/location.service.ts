import type { z } from 'zod';

import type { Database } from '../../db/client.js';
import type { updateLocationSchema } from './location.schema.js';
import { getSharing, listVisibleLocations, lockSharingForSample, removeLocation, saveLocation, setSharing } from './location.repository.js';
import { recordLocationHeartbeat } from '../heartbeat/heartbeat.repository.js';
import { AppError } from '../../shared/errors/app-error.js';

export async function updateLocation(db: Database, actorId: string, input: z.infer<typeof updateLocationSchema>) {
  const row = await db.transaction(async (tx) => {
    if (!await lockSharingForSample(tx, actorId, input)) {
      throw new AppError(409, 'LOCATION_SHARING_DISABLED', 'Режим передачи изменился. Обновите настройку.');
    }
    const saved = await saveLocation(tx, actorId, input);
    await recordLocationHeartbeat(tx, actorId, saved.updatedAt);
    return saved;
  });
  return { ...row, updatedAt: row.updatedAt.toISOString() };
}

export async function stopSharingLocation(db: Database, actorId: string): Promise<{ success: true }> {
  await db.transaction(async (tx) => {
    await setSharing(tx, actorId, 'off');
    await removeLocation(tx, actorId);
  });
  return { success: true };
}

export async function changeSharingMode(db: Database, actorId: string, mode: 'foreground' | 'always') {
  return setSharing(db, actorId, mode);
}

export { getSharing };

export async function getLocations(db: Database, actorId: string) {
  const rows = await listVisibleLocations(db, actorId);
  return { items: rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() })) };
}
