import type { Database } from '../../db/client.js';
import { canViewUserActivity, canViewUserBattery, canViewUserLocation } from '../groups/group.permissions.js';
import { findHeartbeat, recordHeartbeat } from './heartbeat.repository.js';

export function heartbeatState(lastActiveAt: Date | null, now = Date.now()): 'ACTIVE' | 'RECENTLY_ACTIVE' | 'INACTIVE' | 'UNKNOWN' {
  if (!lastActiveAt) return 'UNKNOWN';
  const age = Math.max(0, now - lastActiveAt.getTime());
  if (age < 5 * 60_000) return 'ACTIVE';
  if (age < 60 * 60_000) return 'RECENTLY_ACTIVE';
  return 'INACTIVE';
}

export async function updateHeartbeat(db: Database, actorId: string, batteryLevel: number | null) {
  const row = await recordHeartbeat(db, actorId, batteryLevel);
  return {
    userId: actorId, lastActiveAt: row.lastActiveAt?.toISOString() ?? null,
    lastLocationAt: row.lastLocationAt?.toISOString() ?? null, batteryLevel: row.batteryLevel,
    state: heartbeatState(row.lastActiveAt),
  };
}

export async function getHeartbeat(db: Database, actorId: string, userId: string) {
  const [activity, location, battery] = await Promise.all([
    canViewUserActivity(db, userId, actorId),
    canViewUserLocation(db, userId, actorId),
    canViewUserBattery(db, userId, actorId),
  ]);
  // An unrelated or blocked viewer receives no signal, even that a heartbeat exists.
  if (!activity && !location && !battery) return null;
  const row = await findHeartbeat(db, userId);
  const lastActiveAt = activity ? row?.lastActiveAt ?? null : null;
  return {
    userId,
    lastActiveAt: lastActiveAt?.toISOString() ?? null,
    lastLocationAt: location ? row?.lastLocationAt?.toISOString() ?? null : null,
    batteryLevel: battery ? row?.batteryLevel ?? null : null,
    state: heartbeatState(lastActiveAt),
  };
}
