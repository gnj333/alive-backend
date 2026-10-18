import { eq } from 'drizzle-orm';

import type { Database, DatabaseTransaction } from '../../db/client.js';
import { userHeartbeats } from '../../db/schema.js';

export async function recordHeartbeat(db: Database, userId: string, batteryLevel: number | null) {
  const [row] = await db.insert(userHeartbeats).values({ userId, lastActiveAt: new Date(), batteryLevel })
    .onConflictDoUpdate({ target: userHeartbeats.userId, set: { lastActiveAt: new Date(), batteryLevel } }).returning();
  if (!row) throw new Error('Heartbeat upsert did not return a row');
  return row;
}

export async function recordLocationHeartbeat(db: Database | DatabaseTransaction, userId: string, updatedAt: Date): Promise<void> {
  await db.insert(userHeartbeats).values({ userId, lastActiveAt: updatedAt, lastLocationAt: updatedAt })
    .onConflictDoUpdate({ target: userHeartbeats.userId, set: { lastActiveAt: updatedAt, lastLocationAt: updatedAt } });
}

export async function findHeartbeat(db: Database, userId: string) {
  const [row] = await db.select().from(userHeartbeats).where(eq(userHeartbeats.userId, userId)).limit(1);
  return row;
}
