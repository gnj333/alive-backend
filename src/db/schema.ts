import { sql } from 'drizzle-orm';
import { boolean, check, doublePrecision, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const groupKind = pgEnum('group_kind', ['family', 'friends', 'colleagues', 'partner', 'custom']);
export const statusActivityType = pgEnum('status_activity_type', [
  'HOME',
  'WORK',
  'DRIVING',
  'WALKING',
  'SLEEPING',
  'BUSY',
  'FREE',
  'CUSTOM',
]);
export const statusReactionType = pgEnum('status_reaction_type', [
  'HEART',
  'LIKE',
  'FIRE',
  'LAUGH',
  'SAD',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    login: text('login').notNull(),
    passwordHash: text('password_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('users_login_unique').on(table.login)],
);

export const profiles = pgTable('profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  avatarKey: text('avatar_key'),
  bio: text('bio'),
  mood: text('mood'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

export const pushTokens = pgTable('push_tokens', {
  token: text('token').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sessionId: uuid('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('push_tokens_user_id_idx').on(table.userId), index('push_tokens_session_id_idx').on(table.sessionId)]);

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid('id').primaryKey(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    receiverId: uuid('receiver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('friend_requests_not_self_check', sql`${table.senderId} <> ${table.receiverId}`),
    uniqueIndex('friend_requests_unordered_pair_unique').on(
      sql`least(${table.senderId}, ${table.receiverId})`,
      sql`greatest(${table.senderId}, ${table.receiverId})`,
    ),
    index('friend_requests_sender_id_idx').on(table.senderId),
    index('friend_requests_receiver_id_idx').on(table.receiverId),
  ],
);

export const friendships = pgTable(
  'friendships',
  {
    id: uuid('id').primaryKey(),
    userLowId: uuid('user_low_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userHighId: uuid('user_high_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('friendships_canonical_pair_check', sql`${table.userLowId} < ${table.userHighId}`),
    uniqueIndex('friendships_pair_unique').on(table.userLowId, table.userHighId),
    index('friendships_user_low_id_idx').on(table.userLowId),
    index('friendships_user_high_id_idx').on(table.userHighId),
  ],
);

export const blockedUsers = pgTable(
  'blocked_users',
  {
    id: uuid('id').primaryKey(),
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('blocked_users_not_self_check', sql`${table.blockerId} <> ${table.blockedId}`),
    uniqueIndex('blocked_users_pair_unique').on(table.blockerId, table.blockedId),
    index('blocked_users_blocker_id_idx').on(table.blockerId),
    index('blocked_users_blocked_id_idx').on(table.blockedId),
  ],
);

export const groups = pgTable(
  'groups',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: groupKind('kind').notNull(),
    name: text('name').notNull(),
    showStatus: boolean('show_status').notNull().default(false),
    showLocation: boolean('show_location').notNull().default(false),
    showActivity: boolean('show_activity').notNull().default(false),
    showBattery: boolean('show_battery').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('groups_name_length_check', sql`char_length(btrim(${table.name})) between 1 and 80`),
    index('groups_owner_id_idx').on(table.ownerId),
  ],
);

export const groupMembers = pgTable(
  'group_members',
  {
    id: uuid('id').primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    friendshipId: uuid('friendship_id')
      .notNull()
      .references(() => friendships.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('group_members_group_friendship_unique').on(table.groupId, table.friendshipId),
    index('group_members_group_id_idx').on(table.groupId),
    index('group_members_friendship_id_idx').on(table.friendshipId),
  ],
);

export const statuses = pgTable(
  'statuses',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text'),
    emoji: text('emoji'),
    mood: text('mood'),
    activityType: statusActivityType('activity_type'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('statuses_owner_created_at_idx').on(table.ownerId, table.createdAt)],
);

export const statusVisibility = pgTable(
  'status_visibility',
  {
    id: uuid('id').primaryKey(),
    statusId: uuid('status_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('status_visibility_status_group_unique').on(table.statusId, table.groupId),
    index('status_visibility_status_id_idx').on(table.statusId),
    index('status_visibility_group_id_idx').on(table.groupId),
  ],
);

export const statusMedia = pgTable(
  'status_media',
  {
    id: uuid('id').primaryKey(),
    statusId: uuid('status_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull(),
    size: integer('size').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('status_media_status_id_unique').on(table.statusId),
    check('status_media_size_check', sql`${table.size} between 1 and 5242880`),
  ],
);

export const statusReactions = pgTable(
  'status_reactions',
  {
    id: uuid('id').primaryKey(),
    statusId: uuid('status_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: statusReactionType('type').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('status_reactions_status_user_unique').on(table.statusId, table.userId),
    index('status_reactions_user_id_idx').on(table.userId),
  ],
);

export const statusComments = pgTable(
  'status_comments',
  {
    id: uuid('id').primaryKey(),
    statusId: uuid('status_id')
      .notNull()
      .references(() => statuses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('status_comments_text_length_check', sql`char_length(btrim(${table.text})) between 1 and 1000`),
    index('status_comments_status_created_at_idx').on(table.statusId, table.createdAt),
    index('status_comments_user_id_idx').on(table.userId),
  ],
);

export const statusViews = pgTable(
  'status_views',
  {
    id: uuid('id').primaryKey(),
    statusId: uuid('status_id').notNull().references(() => statuses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('status_views_status_user_unique').on(table.statusId, table.userId),
    index('status_views_user_id_idx').on(table.userId),
  ],
);

export const userLocations = pgTable('user_locations', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  accuracy: doublePrecision('accuracy'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check('user_locations_latitude_check', sql`${table.latitude} between -90 and 90`),
  check('user_locations_longitude_check', sql`${table.longitude} between -180 and 180`),
  check('user_locations_accuracy_check', sql`${table.accuracy} is null or ${table.accuracy} >= 0`),
]);

export const locationSharingMode = pgEnum('location_sharing_mode', ['off', 'foreground', 'always']);
export const locationSharing = pgTable('location_sharing', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  mode: locationSharingMode('mode').notNull().default('off'),
  revision: uuid('revision').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userHeartbeats = pgTable('user_heartbeats', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
  lastLocationAt: timestamp('last_location_at', { withTimezone: true }),
  batteryLevel: integer('battery_level'),
}, (table) => [check('user_heartbeats_battery_level_check', sql`${table.batteryLevel} is null or ${table.batteryLevel} between 0 and 100`)]);

export const safeWalkSessions = pgTable('safe_walk_sessions', {
  id: uuid('id').primaryKey(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('safe_walk_one_active_per_owner').on(table.ownerId).where(sql`${table.finishedAt} is null`),
  index('safe_walk_owner_started_idx').on(table.ownerId, table.startedAt),
]);

export const safeWalkObservers = pgTable('safe_walk_observers', {
  sessionId: uuid('session_id').notNull().references(() => safeWalkSessions.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (table) => [
  uniqueIndex('safe_walk_observers_pair_unique').on(table.sessionId, table.userId),
  index('safe_walk_observers_user_idx').on(table.userId),
]);

export const sosState = pgEnum('sos_state', ['active', 'resolved', 'cancelled']);
export const sosEvents = pgTable('sos_events', {
  id: uuid('id').primaryKey(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  recipientIds: uuid('recipient_ids').array().notNull(),
  state: sosState('state').notNull().default('active'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  accuracy: doublePrecision('accuracy'),
  locationUpdatedAt: timestamp('location_updated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
}, (table) => [
  index('sos_events_owner_created_idx').on(table.ownerId, table.createdAt),
  index('sos_events_recipient_ids_idx').using('gin', table.recipientIds),
  check('sos_events_latitude_check', sql`${table.latitude} is null or ${table.latitude} between -90 and 90`),
  check('sos_events_longitude_check', sql`${table.longitude} is null or ${table.longitude} between -180 and 180`),
]);
