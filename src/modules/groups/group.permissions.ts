import type { Database } from '../../db/client.js';
import { hasGroupPermission, type GroupPermission } from './group.repository.js';

export function canViewUserData(
  db: Database,
  params: { ownerId: string; viewerId: string; permission: GroupPermission },
): Promise<boolean> {
  return hasGroupPermission(db, params);
}

export function canViewUserStatus(db: Database, ownerId: string, viewerId: string): Promise<boolean> {
  return canViewUserData(db, { ownerId, viewerId, permission: 'showStatus' });
}

export function canViewUserLocation(db: Database, ownerId: string, viewerId: string): Promise<boolean> {
  return canViewUserData(db, { ownerId, viewerId, permission: 'showLocation' });
}

export function canViewUserActivity(db: Database, ownerId: string, viewerId: string): Promise<boolean> {
  return canViewUserData(db, { ownerId, viewerId, permission: 'showActivity' });
}

export function canViewUserBattery(db: Database, ownerId: string, viewerId: string): Promise<boolean> {
  return canViewUserData(db, { ownerId, viewerId, permission: 'showBattery' });
}
