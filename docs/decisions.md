# Decisions

## SOS snapshot visibility (item 21)

An explicit SOS sends a snapshot of the latest already published point to current friends in the sender's Family groups, irrespective of ordinary `showLocation`; no point is requested or published by the server during SOS. Recipient UUIDs are frozen on the event so future group members cannot read historical emergencies. A current friendship without a block is required to read the snapshot later; turning off routine sharing does not remove the already sent emergency snapshot. Resolving/cancelling does not erase the original event or location, so recipients can see what they received. This keeps SOS separate from ongoing location sharing.

## 2026-09-29: Safe Walk snapshots observers but never coordinates

The owner explicitly chooses friends with current `showLocation` access and an existing published location. The database snapshots observer IDs so start/finish notifications target exactly that audience, while a partial unique index prevents concurrent active walks. Reading session metadata requires current friendship and no block; coordinates always come from the existing privacy-filtered latest-location read. Losing location permission removes coordinates even for historical sessions. Push/realtime carry only the session ID and follow persistence; the client fetches REST for current state. Foreground-only location collection remains unchanged.

## 2026-09-28: Device tokens follow auth sessions

Expo push tokens are unique per device and attached to the currently authenticated session. Re-registering transfers the token when an account changes on the same device. The server reads only active session tokens and removes them on logout; Expo provider failures are best-effort and never roll back a friend request, reaction or comment. Safe Walk and SOS use the same provider module once those domain events exist.

## 2026-09-28: Heartbeat is a server-timestamped Pulse signal

One row per user stores the latest foreground activity, location-update time and nullable device battery. The client never supplies timestamps or another user ID; a location write updates both tables in one transaction. A read applies independent current group grants: activity controls last active and state, location controls only its timestamp, battery controls the level. Missing signals remain null and missing access is masked as 404. This avoids inferring device usage outside Pulse or collecting location when sharing is off.

## 2026-09-28: Map snapshots are viewer-specific

`GET /locations` joins safe profile fields and the latest status visible to the caller. Location and status privacy are checked independently. Socket.IO sends only the affected user ID to currently authorized location viewers; after sharing stops, the previously authorized audience receives an invalidation ID. The mobile app reloads the REST snapshot rather than trusting a location from a socket payload.

## 2026-09-28: Location sharing was represented by one last-known row (item 13)

In item 13 an explicit `PUT /location` created or replaced a user's sole coordinate, and `DELETE /location` removed it immediately when sharing was turned off. At that stage the row itself was the durable setting; item 20 added a separate mode and revision to protect against delayed background writes. `GET /locations` applies current owner-created group grants, friendship, and blocklist in its SQL predicate so revocation is immediate. No location history is stored.

## 2026-09-28: Realtime carries identifiers, not private DTOs

Socket.IO shares the Fastify HTTP server and authenticates access JWTs against active sessions. The audience is derived from the same live status visibility predicate as REST; deletion snapshots the audience before removing the status, while visibility updates notify both old and new audiences with an ID only. Clients obtain viewer-specific counts and content from protected REST reads. No separate realtime service, shared state store, or Redis adapter is needed.

## 2026-09-22: Runtime schemas are the OpenAPI source

Fastify routes use Zod schemas through `fastify-type-provider-zod`. Swagger transforms those same schemas into OpenAPI, preventing a separate handwritten contract from drifting away from runtime behavior.

## 2026-09-22: No domain tables in the foundation item

The initial migration only validates the migration pipeline. User and session tables belong to the authentication plan item and are not created prematurely.

## 2026-09-22: Refresh tokens rotate inside persistent sessions

Access tokens expire after 15 minutes and refresh sessions after 30 days by default. JWTs identify a database session, contain a unique `jti`, and refresh tokens rotate on every use. The database stores only the SHA-256 hash of the current refresh token. Revoking a session also invalidates its otherwise-unexpired access token because protected requests verify session state.

## 2026-09-22: Profiles are created lazily

New users can read `/users/me` immediately through a left join and receive nullable profile fields. The one-to-one `profiles` row is upserted on the first edit or avatar upload, keeping registration independent while preserving one profile per user.

## 2026-09-22: Avatar uploads pass through the API

The mobile client sends one bounded multipart image to the authenticated backend. The backend validates type and size, generates the object key, uploads to S3-compatible storage, and stores the public URL. Replaced objects are deleted best-effort; no image-processing worker, presigned flow, or queue is introduced for the MVP.

## 2026-09-22: User pairs have one canonical database identity

Friendships store the lower UUID first and enforce that ordering in PostgreSQL. Pending requests keep sender/receiver direction but use a unique index over the least and greatest UUID, so opposite-direction duplicates cannot exist. This keeps pair invariants safe under concurrent requests without introducing a separate relationship aggregate.

## 2026-09-22: Blocking hides profiles symmetrically

A block in either direction removes both users from each other's search results and makes `GET /users/:id` return `USER_NOT_FOUND`, avoiding disclosure through profile lookup. The blocker's explicit `GET /blocked-users` list remains available for account controls. Blocking atomically removes requests and friendship; unblocking creates no implicit relationship.

## 2026-09-23: Group kinds are stable values, not unique slots

Group kind is stored as the PostgreSQL enum `family | friends | colleagues | partner | custom` and exposed with the same API values. It is descriptive metadata, not identity: there is no uniqueness constraint on kind, so users may create several same-kind groups with different names without coupling persistence to localized labels.

## 2026-09-23: Group membership references friendship

A group membership references `friendships.id` rather than storing a standalone member user ID. The service only accepts a friendship involving the authenticated group owner, and `(group_id, friendship_id)` is unique. The cascading friendship foreign key makes unfriend and block automatically revoke memberships without duplicate cleanup logic or stale group access.

## 2026-09-23: Privacy grants belong to groups and fail closed

The four MVP privacy grants are non-null booleans on `groups`, defaulting to `false`. They have the same lifecycle and cardinality as a group, so a separate permission table would add joins and missing-row semantics without adding value. For viewers in multiple groups, permissions combine with OR: one current friendship-backed membership may grant a data category. Owners can always read their own data. Permission lookup verifies the owner/viewer friendship pair rather than trusting a membership foreign key in isolation, and future protected resource queries must apply the corresponding backend check.

## 2026-09-23: Status visibility is selected per status and evaluated live

Each status stores its selected group IDs in `status_visibility`; an empty selection intentionally means owner-only. A non-owner must still have a current friendship-backed membership in one selected group whose current `showStatus` grant is enabled. This means removing a member, friendship, group, status visibility row, or permission revokes access immediately without copying audience user IDs into the status.

## 2026-09-23: Status images remain private objects

Status DTOs expose only the authenticated relative endpoint `/statuses/:id/image`. The endpoint repeats the live status visibility query before reading the private storage key, so stale client knowledge of an image path cannot bypass changed privacy. Local MinIO grants anonymous reads only under the avatar prefix; status objects are not public. Upload and replacement failures remove the newly uploaded object best-effort, while deletion of superseded objects remains best-effort after the database commit.

## 2026-09-24: Feed uses offset pagination for MVP

`GET /feed` follows the existing `{ limit, offset, nextOffset }` API shape with a maximum page size of 50. This keeps the mobile contract and implementation simple for MVP data volumes. Results use deterministic `createdAt DESC, id DESC` ordering; offset pagination may shift when a new status is published between page requests, and the mobile store defensively deduplicates IDs.

## 2026-09-25: Reactions use a singleton upsert and stable types

Reaction values are persisted and exposed as the stable enum `HEART | LIKE | FIRE | LAUGH | SAD`; clients own the emoji presentation. A unique `(status_id, user_id)` index and one PostgreSQL upsert implement both create and replacement without races. Mutation responses return the canonical count and viewer reaction so clients can update a feed item without reloading the feed. Reaction lists and counts omit reactors blocked in either direction relative to the viewer, preserving the existing profile-hiding rule. Socket delivery remains deferred to the realtime plan item.

## 2026-09-25: Comment mutations return viewer-visible counts

Comments are separate rows with no uniqueness restriction because one user may participate several times in a discussion. List, create, and delete all repeat live status visibility; only the comment author may delete a row. Mutation responses include the canonical viewer-visible count so mobile can patch feed state without refetching. Blocked authors are omitted from lists and counts, matching reaction privacy, while Socket.IO and notifications remain deferred to their dedicated plan items.
## 2026-09-29: Фоновая геолокация с явным согласием (пункт 20)

Сервер хранит выбранный режим независимо от последней точки и при каждой смене режима выдаёт новую UUID-ревизию. Приём координат требует совпадения ревизии; фоновый источник принимается только в режиме `always`. Транзакция сериализует смену настройки и запись точки, поэтому запоздавшая задача не может восстановить удалённую после выключения точку. Режим относится к аккаунту; конкретная фоновая задача дополнительно привязана к аккаунту и ревизии на устройстве. Существующие координаты при миграции остаются доступны в режиме foreground.
