import { and, asc, eq, or, sql } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { blockedUsers, friendRequests, friendships, profiles, users } from '../../db/schema.js';
import type { Relationship } from './friend.types.js';

export type SocialUserRecord = {
  id: string;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  mood: string | null;
  relationshipStatus: Relationship['status'];
  requestId: string | null;
};

export type FriendRequestRecord = SocialUserRecord & {
  friendRequestId: string;
  friendRequestCreatedAt: Date;
};

export type BlockedUserRecord = SocialUserRecord & {
  blockId: string;
  blockedAt: Date;
};

function canonicalPair(firstUserId: string, secondUserId: string): [string, string] {
  return firstUserId < secondUserId
    ? [firstUserId, secondUserId]
    : [secondUserId, firstUserId];
}

function relationshipSelection(actorId: string) {
  return {
    relationshipStatus: sql<Relationship['status']>`case
      when exists (
        select 1 from ${friendships}
        where (${friendships.userLowId} = ${actorId} and ${friendships.userHighId} = ${users.id})
           or (${friendships.userLowId} = ${users.id} and ${friendships.userHighId} = ${actorId})
      ) then 'friend'
      when exists (
        select 1 from ${friendRequests}
        where ${friendRequests.senderId} = ${actorId} and ${friendRequests.receiverId} = ${users.id}
      ) then 'outgoing_request'
      when exists (
        select 1 from ${friendRequests}
        where ${friendRequests.senderId} = ${users.id} and ${friendRequests.receiverId} = ${actorId}
      ) then 'incoming_request'
      else 'none'
    end`,
    requestId: sql<string | null>`(
      select ${friendRequests.id} from ${friendRequests}
      where (${friendRequests.senderId} = ${actorId} and ${friendRequests.receiverId} = ${users.id})
         or (${friendRequests.senderId} = ${users.id} and ${friendRequests.receiverId} = ${actorId})
      limit 1
    )`,
  };
}

function socialUserSelection(actorId: string) {
  return {
    id: users.id,
    login: users.login,
    displayName: profiles.displayName,
    avatarUrl: profiles.avatarUrl,
    mood: profiles.mood,
    ...relationshipSelection(actorId),
  };
}

function escapedContainsPattern(query: string): string {
  return `%${query.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
}

export async function userExists(db: Database, userId: string): Promise<boolean> {
  const [record] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
  return Boolean(record);
}

export async function isEitherUserBlocked(
  db: Pick<Database, 'select'>,
  firstUserId: string,
  secondUserId: string,
): Promise<boolean> {
  const [record] = await db
    .select({ id: blockedUsers.id })
    .from(blockedUsers)
    .where(
      or(
        and(eq(blockedUsers.blockerId, firstUserId), eq(blockedUsers.blockedId, secondUserId)),
        and(eq(blockedUsers.blockerId, secondUserId), eq(blockedUsers.blockedId, firstUserId)),
      ),
    )
    .limit(1);
  return Boolean(record);
}

export async function findPairFriendship(
  db: Database,
  firstUserId: string,
  secondUserId: string,
): Promise<(typeof friendships.$inferSelect) | undefined> {
  const [userLowId, userHighId] = canonicalPair(firstUserId, secondUserId);
  const [record] = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.userLowId, userLowId), eq(friendships.userHighId, userHighId)))
    .limit(1);
  return record;
}

export async function findPairFriendRequest(
  db: Database,
  firstUserId: string,
  secondUserId: string,
): Promise<(typeof friendRequests.$inferSelect) | undefined> {
  const [record] = await db
    .select()
    .from(friendRequests)
    .where(
      or(
        and(eq(friendRequests.senderId, firstUserId), eq(friendRequests.receiverId, secondUserId)),
        and(eq(friendRequests.senderId, secondUserId), eq(friendRequests.receiverId, firstUserId)),
      ),
    )
    .limit(1);
  return record;
}

export async function searchUsers(
  db: Database,
  params: { actorId: string; query: string; limit: number; offset: number },
): Promise<SocialUserRecord[]> {
  const pattern = escapedContainsPattern(params.query);
  return db
    .select(socialUserSelection(params.actorId))
    .from(users)
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(
      and(
        sql`${users.id} <> ${params.actorId}`,
        sql`(${users.login} ilike ${pattern} escape '\\' or ${profiles.displayName} ilike ${pattern} escape '\\')`,
        sql`not exists (
          select 1 from ${blockedUsers}
          where (${blockedUsers.blockerId} = ${params.actorId} and ${blockedUsers.blockedId} = ${users.id})
             or (${blockedUsers.blockerId} = ${users.id} and ${blockedUsers.blockedId} = ${params.actorId})
        )`,
      ),
    )
    .orderBy(asc(users.login), asc(users.id))
    .limit(params.limit)
    .offset(params.offset);
}

export async function findSocialUser(
  db: Database,
  actorId: string,
  userId: string,
): Promise<SocialUserRecord | undefined> {
  const [record] = await db
    .select(socialUserSelection(actorId))
    .from(users)
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(eq(users.id, userId))
    .limit(1);
  return record;
}

export async function insertFriendRequest(
  db: Database,
  params: { id: string; senderId: string; receiverId: string },
): Promise<typeof friendRequests.$inferSelect> {
  const [record] = await db.insert(friendRequests).values(params).returning();
  if (!record) {
    throw new Error('Friend request insert did not return a row');
  }
  return record;
}

export async function listIncomingFriendRequests(db: Database, actorId: string): Promise<FriendRequestRecord[]> {
  return db
    .select({
      ...socialUserSelection(actorId),
      friendRequestId: friendRequests.id,
      friendRequestCreatedAt: friendRequests.createdAt,
    })
    .from(friendRequests)
    .innerJoin(users, eq(users.id, friendRequests.senderId))
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(eq(friendRequests.receiverId, actorId))
    .orderBy(asc(friendRequests.createdAt), asc(friendRequests.id));
}

export async function listOutgoingFriendRequests(db: Database, actorId: string): Promise<FriendRequestRecord[]> {
  return db
    .select({
      ...socialUserSelection(actorId),
      friendRequestId: friendRequests.id,
      friendRequestCreatedAt: friendRequests.createdAt,
    })
    .from(friendRequests)
    .innerJoin(users, eq(users.id, friendRequests.receiverId))
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(eq(friendRequests.senderId, actorId))
    .orderBy(asc(friendRequests.createdAt), asc(friendRequests.id));
}

export async function cancelFriendRequest(db: Database, requestId: string, senderId: string): Promise<boolean> {
  const deleted = await db
    .delete(friendRequests)
    .where(and(eq(friendRequests.id, requestId), eq(friendRequests.senderId, senderId)))
    .returning({ id: friendRequests.id });
  return deleted.length === 1;
}

export async function rejectFriendRequest(db: Database, requestId: string, receiverId: string): Promise<boolean> {
  const deleted = await db
    .delete(friendRequests)
    .where(and(eq(friendRequests.id, requestId), eq(friendRequests.receiverId, receiverId)))
    .returning({ id: friendRequests.id });
  return deleted.length === 1;
}

export async function acceptFriendRequestTransaction(
  db: Database,
  params: { requestId: string; receiverId: string; friendshipId: string },
): Promise<{ status: 'accepted'; friendId: string } | { status: 'blocked' } | { status: 'not_found' }> {
  return db.transaction(async (transaction) => {
    const [request] = await transaction
      .select()
      .from(friendRequests)
      .where(and(eq(friendRequests.id, params.requestId), eq(friendRequests.receiverId, params.receiverId)))
      .limit(1)
      .for('update');
    if (!request) {
      return { status: 'not_found' };
    }

    if (await isEitherUserBlocked(transaction, request.senderId, request.receiverId)) {
      return { status: 'blocked' };
    }

    const [userLowId, userHighId] = canonicalPair(request.senderId, request.receiverId);
    await transaction
      .insert(friendships)
      .values({ id: params.friendshipId, userLowId, userHighId })
      .onConflictDoNothing({ target: [friendships.userLowId, friendships.userHighId] });
    await transaction.delete(friendRequests).where(eq(friendRequests.id, request.id));
    return { status: 'accepted', friendId: request.senderId };
  });
}

export async function listFriends(db: Database, actorId: string): Promise<SocialUserRecord[]> {
  return db
    .select(socialUserSelection(actorId))
    .from(friendships)
    .innerJoin(
      users,
      or(
        and(eq(friendships.userLowId, actorId), eq(users.id, friendships.userHighId)),
        and(eq(friendships.userHighId, actorId), eq(users.id, friendships.userLowId)),
      ),
    )
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(or(eq(friendships.userLowId, actorId), eq(friendships.userHighId, actorId)))
    .orderBy(asc(users.login), asc(users.id));
}

export async function removeFriendship(db: Database, actorId: string, userId: string): Promise<boolean> {
  const [userLowId, userHighId] = canonicalPair(actorId, userId);
  const deleted = await db
    .delete(friendships)
    .where(and(eq(friendships.userLowId, userLowId), eq(friendships.userHighId, userHighId)))
    .returning({ id: friendships.id });
  return deleted.length === 1;
}

export async function blockUserTransaction(
  db: Database,
  params: { id: string; blockerId: string; blockedId: string },
): Promise<typeof blockedUsers.$inferSelect> {
  return db.transaction(async (transaction) => {
    await transaction
      .insert(blockedUsers)
      .values(params)
      .onConflictDoNothing({ target: [blockedUsers.blockerId, blockedUsers.blockedId] });

    await transaction.delete(friendRequests).where(
      or(
        and(eq(friendRequests.senderId, params.blockerId), eq(friendRequests.receiverId, params.blockedId)),
        and(eq(friendRequests.senderId, params.blockedId), eq(friendRequests.receiverId, params.blockerId)),
      ),
    );
    const [userLowId, userHighId] = canonicalPair(params.blockerId, params.blockedId);
    await transaction
      .delete(friendships)
      .where(and(eq(friendships.userLowId, userLowId), eq(friendships.userHighId, userHighId)));

    const [record] = await transaction
      .select()
      .from(blockedUsers)
      .where(and(eq(blockedUsers.blockerId, params.blockerId), eq(blockedUsers.blockedId, params.blockedId)))
      .limit(1);
    if (!record) {
      throw new Error('Blocked user insert did not return a row');
    }
    return record;
  });
}

export async function listBlockedUsers(db: Database, actorId: string): Promise<BlockedUserRecord[]> {
  return db
    .select({
      ...socialUserSelection(actorId),
      blockId: blockedUsers.id,
      blockedAt: blockedUsers.createdAt,
    })
    .from(blockedUsers)
    .innerJoin(users, eq(users.id, blockedUsers.blockedId))
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(eq(blockedUsers.blockerId, actorId))
    .orderBy(asc(blockedUsers.createdAt), asc(blockedUsers.id));
}

export async function unblockUser(db: Database, blockerId: string, blockedId: string): Promise<boolean> {
  const deleted = await db
    .delete(blockedUsers)
    .where(and(eq(blockedUsers.blockerId, blockerId), eq(blockedUsers.blockedId, blockedId)))
    .returning({ id: blockedUsers.id });
  return deleted.length === 1;
}
