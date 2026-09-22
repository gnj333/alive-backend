# Database

PostgreSQL 17 is used locally through `infra/docker-compose.yml`. The default local connection is `postgres://pulse:pulse@localhost:5432/pulse`.

Run migrations with `npm run db:migrate`. Migration `0000_initial` establishes the migration history, `0001_chubby_marvel_boy` creates the authentication tables, `0002_round_william_stryker` creates profiles, and `0003_oval_justin_hammer` creates friendship and block tables.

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
