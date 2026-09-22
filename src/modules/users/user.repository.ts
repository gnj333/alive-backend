import { eq } from 'drizzle-orm';

import type { Database } from '../../db/client.js';
import { profiles, users } from '../../db/schema.js';
import type { UpdateProfileInput } from './user.types.js';

export type UserProfileRecord = {
  id: string;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  bio: string | null;
  mood: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export async function findUserProfile(db: Database, userId: string): Promise<UserProfileRecord | undefined> {
  const [record] = await db
    .select({
      id: users.id,
      login: users.login,
      displayName: profiles.displayName,
      avatarUrl: profiles.avatarUrl,
      avatarKey: profiles.avatarKey,
      bio: profiles.bio,
      mood: profiles.mood,
      createdAt: users.createdAt,
      profileUpdatedAt: profiles.updatedAt,
      userUpdatedAt: users.updatedAt,
    })
    .from(users)
    .leftJoin(profiles, eq(users.id, profiles.userId))
    .where(eq(users.id, userId))
    .limit(1);

  if (!record) {
    return undefined;
  }
  return { ...record, updatedAt: record.profileUpdatedAt ?? record.userUpdatedAt };
}

export async function upsertUserProfile(
  db: Database,
  userId: string,
  input: UpdateProfileInput,
): Promise<void> {
  await db
    .insert(profiles)
    .values({ userId, ...input })
    .onConflictDoUpdate({ target: profiles.userId, set: { ...input, updatedAt: new Date() } });
}

export async function updateAvatar(
  db: Database,
  userId: string,
  avatarUrl: string,
  avatarKey: string,
): Promise<void> {
  await db
    .insert(profiles)
    .values({ userId, avatarUrl, avatarKey })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { avatarUrl, avatarKey, updatedAt: new Date() },
    });
}
