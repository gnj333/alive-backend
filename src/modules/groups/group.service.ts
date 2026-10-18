import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { friendshipNotFound } from '../friends/friend.errors.js';
import { findPairFriendship } from '../friends/friend.repository.js';
import { groupMemberNotFound, groupNotFound } from './group.errors.js';
import {
  deleteGroupMember as deleteGroupMemberRecord,
  deleteOwnedGroup,
  findOwnedGroup,
  insertGroup,
  insertGroupMember,
  listGroupMembers,
  listOwnedGroups,
  updateOwnedGroup,
  type GroupMemberRecord,
  type GroupRecord,
} from './group.repository.js';
import type { CreateGroupInput, Group, GroupMember, UpdateGroupInput } from './group.types.js';

function toGroup(record: GroupRecord): Group {
  return {
    id: record.id,
    kind: record.kind,
    name: record.name,
    memberCount: record.memberCount,
    permissions: {
      showStatus: record.showStatus,
      showLocation: record.showLocation,
      showActivity: record.showActivity,
      showBattery: record.showBattery,
    },
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toGroupMember(record: GroupMemberRecord): GroupMember {
  return {
    id: record.membershipId,
    user: {
      id: record.userId,
      login: record.login,
      displayName: record.displayName,
      avatarUrl: record.avatarUrl,
      mood: record.mood,
    },
    createdAt: record.membershipCreatedAt.toISOString(),
  };
}

async function requireOwnedGroup(db: Database, actorId: string, groupId: string): Promise<GroupRecord> {
  const group = await findOwnedGroup(db, groupId, actorId);
  if (!group) {
    throw groupNotFound();
  }
  return group;
}

export async function createGroup(db: Database, actorId: string, input: CreateGroupInput): Promise<Group> {
  return toGroup(await insertGroup(db, { id: randomUUID(), ownerId: actorId, ...input }));
}

export async function getGroups(db: Database, actorId: string): Promise<{ items: Group[] }> {
  return { items: (await listOwnedGroups(db, actorId)).map(toGroup) };
}

export async function getGroup(db: Database, actorId: string, groupId: string): Promise<Group> {
  return toGroup(await requireOwnedGroup(db, actorId, groupId));
}

export async function updateGroup(
  db: Database,
  actorId: string,
  groupId: string,
  input: UpdateGroupInput,
): Promise<Group> {
  if (!(await updateOwnedGroup(db, groupId, actorId, input))) {
    throw groupNotFound();
  }
  return toGroup(await requireOwnedGroup(db, actorId, groupId));
}

export async function deleteGroup(db: Database, actorId: string, groupId: string): Promise<void> {
  if (!(await deleteOwnedGroup(db, groupId, actorId))) {
    throw groupNotFound();
  }
}

export async function getGroupMembers(
  db: Database,
  actorId: string,
  groupId: string,
): Promise<{ items: GroupMember[] }> {
  await requireOwnedGroup(db, actorId, groupId);
  return { items: (await listGroupMembers(db, groupId, actorId)).map(toGroupMember) };
}

export async function addGroupMember(
  db: Database,
  actorId: string,
  groupId: string,
  userId: string,
): Promise<GroupMember> {
  await requireOwnedGroup(db, actorId, groupId);
  const friendship = await findPairFriendship(db, actorId, userId);
  if (!friendship) {
    throw friendshipNotFound();
  }
  return toGroupMember(await insertGroupMember(db, {
    id: randomUUID(),
    groupId,
    friendshipId: friendship.id,
    ownerId: actorId,
  }));
}

export async function deleteGroupMember(
  db: Database,
  actorId: string,
  groupId: string,
  userId: string,
): Promise<void> {
  await requireOwnedGroup(db, actorId, groupId);
  const friendship = await findPairFriendship(db, actorId, userId);
  if (!friendship || !(await deleteGroupMemberRecord(db, groupId, friendship.id))) {
    throw groupMemberNotFound();
  }
}
