# Database

## SOS (migration `0015_workable_magneto`)

`sos_events`: UUID primary key, `owner_id` FK to users, `recipient_ids` UUID array fixed at send time (GIN index), `state` enum (`active`, `resolved`, `cancelled`), nullable snapshot `latitude`, `longitude`, `accuracy`, `location_updated_at`, and server timestamps `created_at` / nullable `closed_at`. Owner/creation index supports history. The point is copied atomically from the sole current `user_locations` record; SOS does not retain a location route. Original recipients are checked again against current friendship and both block directions on read/delivery.

PostgreSQL 17 is used locally through `infra/docker-compose.yml`. The default local connection is `postgres://pulse:pulse@localhost:5432/pulse`.

Run migrations with `npm run db:migrate`. Migration `0000_initial` establishes the migration history, `0001_chubby_marvel_boy` creates the authentication tables, `0002_round_william_stryker` creates profiles, `0003_oval_justin_hammer` creates friendship and block tables, `0004_ordinary_human_cannonball` creates groups and group memberships, `0005_keen_morlun` adds group privacy grants, `0006_heavy_sue_storm` creates statuses, visibility, and media, `0007_naive_crusher_hogan` creates status reactions, `0008_elite_calypso` creates status comments, `0009_flawless_triathlon` creates status views, `0010_loving_infant_terrible` creates user locations, `0011_volatile_nighthawk` creates user heartbeats, `0012_quick_boomer` creates push tokens, `0013_natural_warpath` creates Safe Walk sessions and observers, and `0014_conscious_slyde` creates sharing preferences and migrates previously published locations into foreground mode.

## `location_sharing`

- `user_id`: primary key and cascading FK to users (one setting per user)
- `mode`: enum `off | foreground | always`, non-null, defaults to off
- `revision`: UUID rotated on every change; a write must supply the current revision
- `updated_at`: UTC timestamp

The setting remains even when there is no point. Mode/revision checking locks the setting row in the same transaction as the latest point and heartbeat update; switching off rotates revision and deletes the point atomically. Existing published points are migrated as foreground sharing. No route history is stored.

## `safe_walk_sessions`, `safe_walk_observers`

- `safe_walk_sessions`: UUID primary key `id`, owner FK `owner_id` (cascade), `started_at` (UTC, default now), nullable `finished_at` (UTC). Partial unique index on owner where `finished_at IS NULL` prevents multiple concurrent active walks; owner/start index supports list reads.
- `safe_walk_observers`: session FK `session_id` and user FK `user_id` (both cascade), unique pair and user index. Chosen observers are snapshotted at start; current friendship and block status are checked on reads, and location sharing/permissions are evaluated against `user_locations` rather than storing coordinates in this table.

## `push_tokens`

- `token`: unique Expo device token, primary key; never returned in API responses or logged
- `user_id`: cascading foreign key to `users.id`, indexed
- `session_id`: cascading foreign key to `sessions.id`, indexed
- `created_at`, `updated_at`: timezone-aware timestamps

One device token belongs to at most one active session; registering it again transfers ownership. Sending checks both session revocation and expiry; logout deletes that session's tokens. Expo invalid-device responses remove tokens.

## `user_heartbeats`

- `user_id`: primary key and cascading foreign key to `users.id` (one row per user)
- `last_active_at`: nullable UTC timestamp of latest foreground heartbeat or location update
- `last_location_at`: nullable UTC timestamp of latest coordinate write; remains historical if sharing is turned off
- `battery_level`: nullable integer percentage constrained to 0..100

No row is necessary until the first heartbeat or location write. Coordinate and timestamps are updated transactionally. API read filtering uses current friendship-backed group grants separately for each field.

## `user_locations`

- `user_id`: primary key, cascading foreign key to `users.id` (one latest coordinate per user)
- `latitude`, `longitude`: non-null double precision with range checks (-90..90, -180..180)
- `accuracy`: nullable nonnegative double precision in meters
- `updated_at`: UTC timezone-aware timestamp of latest write

Row existence indicates a published latest point; the sharing preference is in `location_sharing`. Disabling sharing deletes the row; a read checks current privacy grants and blocklist rather than storing recipient IDs.

## `users`

- `id`: UUID primary key
- `login`: unique normalized login
- `password_hash`: Argon2id hash; never returned by the API
- `created_at`, `updated_at`: timezone-aware timestamps

## `sessions`

- `id`: UUID primary key and JWT session identifier
- `user_id`: owner, cascading foreign key to `users.id`
- `refresh_token_hash`: SHA-256 hash of the current refresh token
- `expires_at`: absolute refresh-session expiry
- `created_at`, `updated_at`: timezone-aware timestamps
- `revoked_at`: nullable explicit revocation timestamp

Only the current rotated refresh-token hash is retained. No plaintext refresh tokens are stored.

## `profiles`

- `user_id`: UUID primary key and cascading foreign key to `users.id`
- `display_name`, `bio`, `mood`: nullable user-authored profile fields
- `avatar_url`: nullable public S3-compatible object URL returned to clients
- `avatar_key`: nullable private storage key used when replacing the object; never returned by the API
- `created_at`, `updated_at`: timezone-aware timestamps

The row is created lazily on the first profile edit or avatar upload. A left join lets newly registered users read a complete profile response with nullable fields before that row exists.

## `friend_requests`

- `id`: UUID primary key
- `sender_id`, `receiver_id`: cascading foreign keys to `users.id`
- `created_at`, `updated_at`: timezone-aware timestamps

Self-requests are rejected by a check constraint. A unique expression index on `least(sender_id, receiver_id), greatest(sender_id, receiver_id)` permits only one pending request for an unordered user pair. Separate sender and receiver indexes support both request lists.

## `friendships`

- `id`: UUID primary key
- `user_low_id`, `user_high_id`: cascading foreign keys to `users.id`
- `created_at`, `updated_at`: timezone-aware timestamps

Pairs are canonical: a check requires `user_low_id < user_high_id`, and a unique index prevents duplicate friendships. Each side has an index for friend-list lookups.

## `blocked_users`

- `id`: UUID primary key
- `blocker_id`, `blocked_id`: cascading foreign keys to `users.id`
- `created_at`, `updated_at`: timezone-aware timestamps

A check prevents self-blocks, and `(blocker_id, blocked_id)` is unique. Direction is retained because only the blocker's own block list is visible. Both directions are indexed for visibility checks.

## `groups`

- `id`: UUID primary key
- `owner_id`: cascading foreign key to `users.id`
- `kind`: stable `group_kind` enum (`family`, `friends`, `colleagues`, `partner`, `custom`)
- `name`: text with a database check requiring a trimmed length of 1-80 characters
- `show_status`, `show_location`, `show_activity`, `show_battery`: non-null privacy grants, all defaulting to `false`
- `created_at`, `updated_at`: timezone-aware timestamps

`owner_id` is indexed for owner-scoped lists. There is intentionally no uniqueness constraint on `kind` or `(owner_id, kind)`, so an owner can create multiple same-kind groups with different names. Permissions are stored on the group because they share its lifecycle and have exactly one value per group; migration `0005_keen_morlun` adds fail-closed defaults to existing rows.

## `group_members`

- `id`: UUID primary key and public membership identifier
- `group_id`: cascading foreign key to `groups.id`
- `friendship_id`: cascading foreign key to `friendships.id`
- `created_at`: timezone-aware timestamp

`(group_id, friendship_id)` is unique, making membership idempotent at the database boundary. Both foreign keys are indexed. Deleting a friendship through unfriend or block cascades to every associated group membership; deleting a group cascades to its memberships.

## `statuses`

- `id`: UUID primary key
- `owner_id`: cascading foreign key to `users.id`
- `text`, `emoji`, `mood`: nullable status content
- `activity_type`: nullable `status_activity_type` enum (`HOME`, `WORK`, `DRIVING`, `WALKING`, `SLEEPING`, `BUSY`, `FREE`, `CUSTOM`)
- `created_at`, `updated_at`: timezone-aware timestamps

`(owner_id, created_at)` is indexed for per-user status lists. The at-least-one-content rule also considers the optional media row, so it is enforced transactionally by the status service rather than by a cross-table database check.

## `status_visibility`

- `id`: UUID primary key
- `status_id`: cascading foreign key to `statuses.id`
- `group_id`: cascading foreign key to `groups.id`
- `created_at`: timezone-aware timestamp

`(status_id, group_id)` is unique and both foreign keys are indexed. No rows means owner-only visibility. Deleting a group removes that grant and therefore fails closed.

## `status_media`

- `id`: UUID primary key
- `status_id`: cascading foreign key to `statuses.id`, unique to enforce one image
- `storage_key`: private S3-compatible object key, never returned by the API
- `content_type`: validated JPEG, PNG, or WebP media type
- `size`: byte size constrained to 1-5,242,880
- `created_at`: timezone-aware timestamp

Image bytes are read through the authenticated API. Only avatar objects retain anonymous-read access in the local MinIO policy.

## `status_reactions`

- `id`: UUID primary key
- `status_id`: cascading foreign key to `statuses.id`
- `user_id`: cascading foreign key to `users.id`
- `type`: `status_reaction_type` enum (`HEART`, `LIKE`, `FIRE`, `LAUGH`, `SAD`)
- `created_at`, `updated_at`: timezone-aware timestamps

The unique `(status_id, user_id)` index enforces one active reaction per user and status under concurrent requests. The API uses an atomic upsert to replace its type. `user_id` is also indexed; deleting a status or user cascades to the corresponding reactions.

## `status_comments`

- `id`: UUID primary key
- `status_id`: cascading foreign key to `statuses.id`
- `user_id`: cascading foreign key to `users.id`
- `text`: trimmed comment content constrained to 1-1000 characters
- `created_at`: timezone-aware timestamp

`(status_id, created_at)` is indexed for chronological status discussion reads, and `user_id` is indexed for author-scoped maintenance. Multiple comments from one user are intentionally allowed. Deleting a status or user cascades to the corresponding comments.

## `status_views`

- `id`: UUID primary key
- `status_id`: cascading foreign key to `statuses.id`
- `user_id`: cascading foreign key to `users.id`
- `created_at`: timezone-aware timestamp of the first detail open

The unique `(status_id, user_id)` index prevents duplicate views even under concurrent requests. `user_id` is indexed; deleting a status or user cascades to views. Author opens are excluded by the service.
