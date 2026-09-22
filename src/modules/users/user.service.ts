import { randomUUID } from 'node:crypto';

import type { Database } from '../../db/client.js';
import { findSocialUser, isEitherUserBlocked } from '../friends/friend.repository.js';
import type { MediaStorage } from '../media/media.storage.js';
import { invalidAvatar, userNotFound } from './user.errors.js';
import { findUserProfile, updateAvatar, upsertUserProfile, type UserProfileRecord } from './user.repository.js';
import type { UpdateProfileInput, UserProfile } from './user.types.js';

const avatarExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function toUserProfile(
  record: UserProfileRecord,
  relationship: UserProfile['relationship'],
): UserProfile {
  return {
    id: record.id,
    login: record.login,
    displayName: record.displayName,
    avatarUrl: record.avatarUrl,
    bio: record.bio,
    mood: record.mood,
    relationship,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function getUserProfile(db: Database, userId: string, actorId = userId): Promise<UserProfile> {
  if (actorId !== userId && await isEitherUserBlocked(db, actorId, userId)) {
    throw userNotFound();
  }
  const profile = await findUserProfile(db, userId);
  if (!profile) {
    throw userNotFound();
  }
  const socialUser = await findSocialUser(db, actorId, userId);
  if (!socialUser) {
    throw userNotFound();
  }
  return toUserProfile(profile, {
    status: socialUser.relationshipStatus,
    requestId: socialUser.relationshipStatus === 'friend' ? null : socialUser.requestId,
  });
}

export async function updateUserProfile(
  db: Database,
  userId: string,
  input: UpdateProfileInput,
): Promise<UserProfile> {
  await upsertUserProfile(db, userId, input);
  return getUserProfile(db, userId);
}

export async function uploadUserAvatar(params: {
  db: Database;
  storage: MediaStorage;
  userId: string;
  contentType: string;
  body: Buffer;
}): Promise<UserProfile> {
  const extension = avatarExtensions[params.contentType];
  if (!extension || params.body.length === 0 || params.body.length > 5 * 1024 * 1024) {
    throw invalidAvatar();
  }

  const currentProfile = await findUserProfile(params.db, params.userId);
  if (!currentProfile) {
    throw userNotFound();
  }
  const key = `avatars/${params.userId}/${randomUUID()}.${extension}`;
  const avatarUrl = await params.storage.put(key, params.body, params.contentType);

  try {
    await updateAvatar(params.db, params.userId, avatarUrl, key);
  } catch (error) {
    await params.storage.remove(key).catch(() => undefined);
    throw error;
  }

  if (currentProfile.avatarKey) {
    await params.storage.remove(currentProfile.avatarKey).catch(() => undefined);
  }
  return getUserProfile(params.db, params.userId);
}
