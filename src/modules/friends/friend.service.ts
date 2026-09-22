import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { userNotFound } from '../users/user.errors.js';
import {
  blockedUserNotFound,
  friendRequestAlreadyExists,
  friendRequestNotAllowed,
  friendRequestNotFound,
  friendshipNotFound,
  selfBlock,
  selfFriendRequest,
} from './friend.errors.js';
import {
  acceptFriendRequestTransaction,
  blockUserTransaction,
  cancelFriendRequest,
  findPairFriendRequest,
  findPairFriendship,
  findSocialUser,
  insertFriendRequest,
  isEitherUserBlocked,
  listBlockedUsers,
  listFriends,
  listIncomingFriendRequests,
  listOutgoingFriendRequests,
  rejectFriendRequest,
  removeFriendship,
  searchUsers,
  unblockUser,
  userExists,
  type BlockedUserRecord,
  type FriendRequestRecord,
  type SocialUserRecord,
} from './friend.repository.js';
import type {
  BlockedUser,
  FriendRequest,
  SocialUser,
  UserSearchQuery,
  UserSearchResponse,
} from './friend.types.js';

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

function toSocialUser(record: SocialUserRecord): SocialUser {
  return {
    id: record.id,
    login: record.login,
    displayName: record.displayName,
    avatarUrl: record.avatarUrl,
    mood: record.mood,
    relationship: {
      status: record.relationshipStatus,
      requestId: record.relationshipStatus === 'friend' ? null : record.requestId,
    },
  };
}

function toFriendRequest(record: FriendRequestRecord): FriendRequest {
  return {
    id: record.friendRequestId,
    user: toSocialUser(record),
    createdAt: record.friendRequestCreatedAt.toISOString(),
  };
}

function toBlockedUser(record: BlockedUserRecord): BlockedUser {
  return {
    id: record.blockId,
    user: toSocialUser(record),
    createdAt: record.blockedAt.toISOString(),
  };
}

async function getRequiredSocialUser(db: Database, actorId: string, userId: string): Promise<SocialUser> {
  const user = await findSocialUser(db, actorId, userId);
  if (!user) {
    throw userNotFound();
  }
  return toSocialUser(user);
}

export async function searchVisibleUsers(
  db: Database,
  actorId: string,
  query: UserSearchQuery,
): Promise<UserSearchResponse> {
  const records = await searchUsers(db, {
    actorId,
    query: query.q,
    limit: query.limit + 1,
    offset: query.offset,
  });
  const hasMore = records.length > query.limit;
  return {
    items: records.slice(0, query.limit).map(toSocialUser),
    limit: query.limit,
    offset: query.offset,
    nextOffset: hasMore ? query.offset + query.limit : null,
  };
}

export async function createFriendRequest(
  db: Database,
  actorId: string,
  receiverId: string,
): Promise<FriendRequest> {
  if (actorId === receiverId) {
    throw selfFriendRequest();
  }
  if (!(await userExists(db, receiverId))) {
    throw userNotFound();
  }

  const [isBlocked, friendship, existingRequest] = await Promise.all([
    isEitherUserBlocked(db, actorId, receiverId),
    findPairFriendship(db, actorId, receiverId),
    findPairFriendRequest(db, actorId, receiverId),
  ]);
  if (isBlocked || friendship) {
    throw friendRequestNotAllowed();
  }
  if (existingRequest) {
    throw friendRequestAlreadyExists();
  }

  try {
    const request = await insertFriendRequest(db, { id: randomUUID(), senderId: actorId, receiverId });
    const user = await getRequiredSocialUser(db, actorId, receiverId);
    return { id: request.id, user, createdAt: request.createdAt.toISOString() };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw friendRequestAlreadyExists();
    }
    throw error;
  }
}

export async function getIncomingFriendRequests(db: Database, actorId: string): Promise<{ items: FriendRequest[] }> {
  return { items: (await listIncomingFriendRequests(db, actorId)).map(toFriendRequest) };
}

export async function getOutgoingFriendRequests(db: Database, actorId: string): Promise<{ items: FriendRequest[] }> {
  return { items: (await listOutgoingFriendRequests(db, actorId)).map(toFriendRequest) };
}

export async function cancelOwnFriendRequest(db: Database, actorId: string, requestId: string): Promise<void> {
  if (!(await cancelFriendRequest(db, requestId, actorId))) {
    throw friendRequestNotFound();
  }
}

export async function rejectIncomingFriendRequest(db: Database, actorId: string, requestId: string): Promise<void> {
  if (!(await rejectFriendRequest(db, requestId, actorId))) {
    throw friendRequestNotFound();
  }
}

export async function acceptIncomingFriendRequest(
  db: Database,
  actorId: string,
  requestId: string,
): Promise<SocialUser> {
  const result = await acceptFriendRequestTransaction(db, {
    requestId,
    receiverId: actorId,
    friendshipId: randomUUID(),
  });
  if (result.status === 'not_found') {
    throw friendRequestNotFound();
  }
  if (result.status === 'blocked') {
    throw friendRequestNotAllowed();
  }
  return getRequiredSocialUser(db, actorId, result.friendId);
}

export async function getFriends(db: Database, actorId: string): Promise<{ items: SocialUser[] }> {
  return { items: (await listFriends(db, actorId)).map(toSocialUser) };
}

export async function deleteFriend(db: Database, actorId: string, userId: string): Promise<void> {
  if (!(await removeFriendship(db, actorId, userId))) {
    throw friendshipNotFound();
  }
}

export async function getBlockedUsers(db: Database, actorId: string): Promise<{ items: BlockedUser[] }> {
  return { items: (await listBlockedUsers(db, actorId)).map(toBlockedUser) };
}

export async function blockUser(db: Database, actorId: string, userId: string): Promise<BlockedUser> {
  if (actorId === userId) {
    throw selfBlock();
  }
  if (!(await userExists(db, userId))) {
    throw userNotFound();
  }

  const block = await blockUserTransaction(db, { id: randomUUID(), blockerId: actorId, blockedId: userId });
  const user = await getRequiredSocialUser(db, actorId, userId);
  return { id: block.id, user, createdAt: block.createdAt.toISOString() };
}

export async function unblockBlockedUser(db: Database, actorId: string, userId: string): Promise<void> {
  if (!(await unblockUser(db, actorId, userId))) {
    throw blockedUserNotFound();
  }
}
