import { and, asc, eq, or, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { friendships, groupMembers, groups, profiles, users } from '../../db/schema.js';
import type { GroupKind, GroupPermissions, UpdateGroupInput } from './group.types.js';

export type GroupRecord = {
  id: string;
  kind: GroupKind;
  name: string;
  memberCount: number;
  showStatus: boolean;
  showLocation: boolean;
  showActivity: boolean;
  showBattery: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type GroupMemberRecord = {
  membershipId: string;
  userId: string;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  mood: string | null;
  membershipCreatedAt: Date;
};

const groupSelection = {
  id: groups.id,
  kind: groups.kind,
  name: groups.name,
  // The outer id must be qualified: an unqualified id resolves to group_members.id here.
  memberCount: sql<number>`(
    select count(*)::int from ${groupMembers} where ${groupMembers.groupId} = "groups"."id"
  )`,
  showStatus: groups.showStatus,
  showLocation: groups.showLocation,
  showActivity: groups.showActivity,
  showBattery: groups.showBattery,
  createdAt: groups.createdAt,
  updatedAt: groups.updatedAt,
};

const memberSelection = {
  membershipId: groupMembers.id,
  userId: users.id,
  login: users.login,
  displayName: profiles.displayName,
  avatarUrl: profiles.avatarUrl,
  mood: profiles.mood,
  membershipCreatedAt: groupMembers.createdAt,
};

export async function insertGroup(
  db: Database,
  params: { id: string; ownerId: string; kind: GroupKind; name: string },
): Promise<GroupRecord> {
  await db.insert(groups).values(params);
  const group = await findOwnedGroup(db, params.id, params.ownerId);
  if (!group) {
    throw new Error('Group insert did not return a row');
  }
  return group;
}

export async function listOwnedGroups(db: Database, ownerId: string): Promise<GroupRecord[]> {
  return db
    .select(groupSelection)
    .from(groups)
    .where(eq(groups.ownerId, ownerId))
    .orderBy(asc(groups.createdAt), asc(groups.id));
}

export async function findOwnedGroup(
  db: Database,
  groupId: string,
  ownerId: string,
): Promise<GroupRecord | undefined> {
  const [record] = await db
    .select(groupSelection)
    .from(groups)
    .where(and(eq(groups.id, groupId), eq(groups.ownerId, ownerId)))
    .limit(1);
  return record;
}

export async function updateOwnedGroup(
  db: Database,
  groupId: string,
  ownerId: string,
  input: UpdateGroupInput,
): Promise<boolean> {
  const changes = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.permissions ?? {}),
    updatedAt: new Date(),
  };
  const updated = await db
    .update(groups)
    .set(changes)
    .where(and(eq(groups.id, groupId), eq(groups.ownerId, ownerId)))
    .returning({ id: groups.id });
  return updated.length === 1;
}

export type GroupPermission = keyof GroupPermissions;

export async function hasGroupPermission(
  db: Database,
  params: { ownerId: string; viewerId: string; permission: GroupPermission },
): Promise<boolean> {
  if (params.ownerId === params.viewerId) {
    return true;
  }

  const permissionColumn = groups[params.permission];
  const [grant] = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .innerJoin(friendships, eq(friendships.id, groupMembers.friendshipId))
    .where(and(
      eq(groups.ownerId, params.ownerId),
      eq(permissionColumn, true),
      or(
        and(eq(friendships.userLowId, params.ownerId), eq(friendships.userHighId, params.viewerId)),
        and(eq(friendships.userHighId, params.ownerId), eq(friendships.userLowId, params.viewerId)),
      ),
    ))
    .limit(1);
  return grant !== undefined;
}

export async function deleteOwnedGroup(db: Database, groupId: string, ownerId: string): Promise<boolean> {
  const deleted = await db
    .delete(groups)
    .where(and(eq(groups.id, groupId), eq(groups.ownerId, ownerId)))
    .returning({ id: groups.id });
  return deleted.length === 1;
}

function memberQuery(db: Database, ownerId: string) {
  return db
    .select(memberSelection)
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .innerJoin(friendships, eq(friendships.id, groupMembers.friendshipId))
    .innerJoin(
      users,
      or(
        and(eq(friendships.userLowId, ownerId), eq(users.id, friendships.userHighId)),
        and(eq(friendships.userHighId, ownerId), eq(users.id, friendships.userLowId)),
      ),
    )
    .leftJoin(profiles, eq(profiles.userId, users.id));
}

export async function listGroupMembers(
  db: Database,
  groupId: string,
  ownerId: string,
): Promise<GroupMemberRecord[]> {
  return memberQuery(db, ownerId)
    .where(and(eq(groupMembers.groupId, groupId), eq(groups.ownerId, ownerId)))
    .orderBy(asc(groupMembers.createdAt), asc(groupMembers.id));
}

export async function insertGroupMember(
  db: Database,
  params: { id: string; groupId: string; friendshipId: string; ownerId: string },
): Promise<GroupMemberRecord> {
  await db
    .insert(groupMembers)
    .values({ id: params.id, groupId: params.groupId, friendshipId: params.friendshipId })
    .onConflictDoNothing({ target: [groupMembers.groupId, groupMembers.friendshipId] });

  const [record] = await memberQuery(db, params.ownerId)
    .where(and(eq(groupMembers.groupId, params.groupId), eq(groupMembers.friendshipId, params.friendshipId)))
    .limit(1);
  if (!record) {
    throw new Error('Group member insert did not return a row');
  }
  return record;
}

export async function deleteGroupMember(
  db: Database,
  groupId: string,
  friendshipId: string,
): Promise<boolean> {
  const deleted = await db
    .delete(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.friendshipId, friendshipId)))
    .returning({ id: groupMembers.id });
  return deleted.length === 1;
}
