# API

Browser CORS preflight allows `GET`, `HEAD`, `POST`, `PUT`, `PATCH` and `DELETE` for the configured origin(s).

## SOS (authenticated)

- `POST /sos`: explicit SOS to distinct current friends in the sender's own `family` groups (no group location grant required for this explicit emergency send). Requires at least one recipient: `201` SOS DTO, `401 UNAUTHORIZED`, `409 SOS_NO_RECIPIENTS`. Snapshots the last **published** point if one exists; does not silently request device GPS or enable sharing.
- `GET /sos`: last 30 own/received events, `{ "items": [...] }`; `401`. A former friend or blocked user cannot see received events.
- `GET /sos/:id`: UUID path, `200` SOS DTO, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 SOS_NOT_FOUND` for unknown or unauthorized event. Only original recipients who remain friends and unblocked or the owner can read.
- `PATCH /sos/:id`: body `{ "state": "resolved" | "cancelled" }`; owner-only transition from `active`; `200` updated DTO, `400`, `401`, `404 SOS_NOT_FOUND`, `409 SOS_CLOSED` for repeat close.

DTO: `{ id, owner: { id, login, displayName, avatarUrl }, recipientCount, state: "active" | "resolved" | "cancelled", createdAt, closedAt, location }`; `location` is null or `{ latitude, longitude, accuracy, updatedAt }` with the original point's timestamp. The saved emergency snapshot stays attached to the event if regular location sharing later stops, but cannot be read after friendship removal/block. A later Family membership does not grant access to an older event. The map displays this saved point, not live tracking. No route history is stored.

On create, recipients with current access receive Expo push `sos` with `recipientId` and `eventId` and connected recipients receive Socket.IO `sos:changed` with `{ "eventId": "uuid" }`. Closing broadcasts the same ID event to currently eligible original recipients; clients fetch the protected REST DTO. Neither push nor socket messages contain coordinates. Push failure does not undo the saved SOS.

## Safe Walk (authenticated)

- `POST /safe-walks`: body `{ "observerIds": ["uuid"] }` (1–20 distinct UUIDs). Requires the owner's published location and current location visibility for **every** selected friend (friendship, group membership, `showLocation`, no block). One active walk per owner; atomic session + observers insert. `201` Safe Walk DTO; `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `409 LOCATION_REQUIRED | INVALID_OBSERVERS | SAFE_WALK_ACTIVE`.
- `GET /safe-walks`: most recent 30 own/observed walks, `{ "items": [...] }`; `401 UNAUTHORIZED`. Observers must still be friends and not blocked.
- `GET /safe-walks/:id`: `200` Safe Walk DTO, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 SAFE_WALK_NOT_FOUND` for unknown/unauthorized. `:id` is a UUID.
- `POST /safe-walks/:id/finish`: owner marks arrival; `200` updated DTO, `400`, `401`, `404 SAFE_WALK_NOT_FOUND`, `409 SAFE_WALK_FINISHED`. Only a successful transition notifies observers.

DTO: `{ id, owner: { id, login, displayName, avatarUrl }, observerIds, startedAt, finishedAt, location }`. Times are UTC ISO strings; `finishedAt` is null while active. The owner sees all selected observer IDs; an observer sees only their own ID. `location` is `{ latitude, longitude, accuracy, updatedAt }` or null, read from the existing last-known-location mechanism and **re-evaluated for the viewer** on each request. Turning off sharing or revoking `showLocation` hides coordinates immediately without deleting walk metadata. Removing friendship/blocking also revokes metadata access. No route or location history is recorded.

After starting/finishing, selected currently eligible observers receive Expo push (`safe-walk-started` / `safe-walk-finished`) with `recipientId` and `sessionId`; delivery failures do not undo the walk. Connected observers receive `safe-walk:changed` with `{ "sessionId": "uuid" }` only. Both push and realtime are hints to fetch the current protected REST DTO.

## Push notifications (authenticated)

- `PUT /push-tokens`: body `{ "token": "ExponentPushToken[...]" }` (also accepts `ExpoPushToken[...]`, max 256 characters). Associates the device token with the current authenticated session; re-registering moves a token from another session/user. `200 { "success": true }`, `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.
- `DELETE /push-tokens`: same body; idempotently removes only a token registered for the current user **and** session. Same response/error codes. `POST /auth/logout` also removes all tokens belonging to the revoked session; expired/revoked sessions are excluded from delivery even before cleanup.
- On a new friend request, accepted request, reaction set, new comment, Safe Walk start/finish, or SOS send the backend sends an Expo push directly to active tokens of the recipient. No notification is sent to the actor for their own status. A provider failure does not undo the mutation. Push data contains `kind`, `recipientId` and `requestId`/`actorId`/`statusId`/`sessionId`/`eventId`, allowing the app to navigate to existing screens; no private status text or coordinates are included. Expo `DeviceNotRegistered` tokens are deleted.

## Digital Heartbeat (authenticated)

- `PUT /heartbeat`: body `{ "batteryLevel": integer 0..100 | null }`. Records server-side `lastActiveAt` for the bearer user and the latest battery value (`null` when unavailable), without enabling location sharing. Returns `200 { userId, lastActiveAt, lastLocationAt, batteryLevel, state }`; `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`.
- `PUT /location` also records `lastActiveAt` and `lastLocationAt` in the same database transaction as the coordinate update. Removing location sharing does not record a new heartbeat or expose the coordinate.
- `GET /users/:id/heartbeat`: UUID path parameter; same response fields. Activity timestamp and computed state (`ACTIVE` < 5 minutes, `RECENTLY_ACTIVE` < 1 hour, `INACTIVE` otherwise, `UNKNOWN` without permitted data) require `showActivity`. Last-location timestamp requires `showLocation`. Battery requires `showBattery`. Missing or forbidden fields are `null` (state becomes `UNKNOWN`). The owner can read all their own fields. No grants, including unknown users and blocked/unfriended pairs, return `404 HEARTBEAT_NOT_FOUND`; malformed UUID returns `400`, missing session returns `401`. This endpoint does not return coordinates or location history.

## Location sharing (authenticated)

- `GET /location/sharing`: `200 { "mode": "off" | "foreground" | "always", "revision": string | null }`, `401` unauthenticated. A new account starts `off` with a null revision.
- `PUT /location/sharing`: body `{ "mode": "off" | "foreground" | "always" }`; `200` returns the same DTO with a new UUID revision for enabled modes or null for off; `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`. The client requests OS foreground permission before foreground sharing, and OS background permission before explicitly selecting always. Every mode change rotates the revision, invalidating old in-flight samples. Setting off atomically deletes the sole point and notifies former viewers.
- `PUT /location`: body `{ "latitude": number (-90..90), "longitude": number (-180..180), "accuracy": number >= 0 | null, "revision": "uuid", "source": "foreground" | "background" }`. Atomically replaces the caller's sole latest coordinate and updates heartbeat only if the revision matches an enabled mode; `background` requires `always`. `200` returns `{ userId, latitude, longitude, accuracy, updatedAt }` (UTC ISO 8601). `400` invalid input, `401` unauthenticated, `409 LOCATION_SHARING_DISABLED` for stale revision/off/wrong source. A client cannot choose another user ID.
- `DELETE /location`: idempotently switches mode to off, invalidates the revision and deletes the caller's last coordinate in one transaction; `200 { "success": true }`, `401` unauthenticated.
- `GET /locations`: `200 { "items": [{ "userId", "latitude", "longitude", "accuracy", "updatedAt", "login", "displayName", "avatarUrl", "status" }] }`, `401` unauthenticated. `status` is `null` or `{ "text": string|null, "emoji": string|null, "activityType": "HOME"|"WORK"|"DRIVING"|"WALKING"|"SLEEPING"|"BUSY"|"FREE"|"CUSTOM"|null }` from the latest status visible to this viewer. Includes the caller and friends in a current owner-created group with `showLocation=true`. Current friendship/membership and both block directions are checked at read time; status content independently respects `showStatus` and status visibility. Disabling sharing removes the location immediately. No history or background route data is exposed.

## Realtime (Socket.IO)

Connect to the same API origin using Socket.IO default `/socket.io/` path and `auth: { token: accessToken }`. The server checks the access JWT and its active database session; invalid credentials receive `UNAUTHORIZED` during connection. On reconnect, refresh an expired token using the REST auth flow and reload the visible feed. REST endpoints remain authoritative.

Successful REST mutations emit `status:new`, `status:updated`, `status:deleted`, `reaction:changed`, `comment:new`, or `comment:deleted`. Every event carries only `{ "statusId": "uuid" }` and is delivered to currently connected users allowed to view the status; on update, former viewers also receive the ID so they can discard revoked content, and on deletion the pre-delete audience is notified. Never treat an event as authorization to read a status: re-read through the protected REST endpoints. Counts and lists are viewer-specific, so clients fetch the affected status's reactions/comments rather than sharing the mutating user's summary.

After `PUT /location`, `location:updated` with `{ "userId": "uuid" }` is sent only to connected users currently permitted to see that user's location. After `DELETE /location`, the users permitted immediately before deletion receive the same event to remove their marker. It contains no coordinates, profile, or status; clients reload `GET /locations` on receipt and reconnect. Permissions are checked at delivery, and a disconnected client sees the latest state through REST when it reconnects.

Local base URL: `http://localhost:3200`.

## `GET /health`

Public readiness endpoint. It verifies that PostgreSQL accepts a query.

Responses:

- `200`: `{ "status": "ok", "database": "connected" }`
- `503`: `{ "status": "degraded", "database": "disconnected" }`

## API documentation

- Swagger UI: `GET /docs`
- Generated OpenAPI document: `GET /openapi.json`

Errors use `{ "error": { "code": "...", "message": "..." } }`. Unknown routes return `ROUTE_NOT_FOUND` with status `404`.

## Authentication

Logins are normalized to lowercase. Passwords must contain 8-128 characters. Login names contain 3-32 Latin letters, digits, `.`, `_`, or `-`.

### `POST /auth/register`

Public endpoint. Body: `{ "login": "...", "password": "...", "repeatPassword": "..." }`.

- `201`: authenticated user and access/refresh token pair
- `400`: invalid input or mismatched passwords
- `409`: `LOGIN_ALREADY_EXISTS`

### `POST /auth/login`

Public endpoint. Body: `{ "login": "...", "password": "..." }`.

- `200`: authenticated user and access/refresh token pair
- `400`: invalid input
- `401`: `INVALID_CREDENTIALS`

### `POST /auth/refresh`

Public endpoint. Body: `{ "refreshToken": "..." }`. The successful response contains a rotated access/refresh token pair. The previous refresh token becomes invalid.

- `200`: rotated token pair
- `400`: invalid input
- `401`: `INVALID_REFRESH_TOKEN`

### `POST /auth/logout`

Public endpoint accepting the session refresh token in `{ "refreshToken": "..." }`. It revokes the whole session.

- `200`: `{ "success": true }`
- `400`: invalid input
- `401`: `INVALID_REFRESH_TOKEN`

### `GET /auth/me`

Requires `Authorization: Bearer <accessToken>`. The access token and its backing session must both be active.

- `200`: `{ "id", "login", "createdAt", "updatedAt" }`
- `401`: `UNAUTHORIZED`

## User profiles

All profile endpoints require `Authorization: Bearer <accessToken>` and an active session. A profile response contains `id`, `login`, nullable `displayName`, `avatarUrl`, `bio`, `mood`, a `relationship`, and ISO `createdAt`/`updatedAt` timestamps. `relationship` is `{ "status": "none" | "incoming_request" | "outgoing_request" | "friend", "requestId": string | null }`; friends always have a null `requestId`.

### `GET /users/me`

Returns the authenticated user's profile. Before the first edit, optional profile fields are `null`.

- `200`: profile
- `401`: `UNAUTHORIZED`

### `PATCH /users/me`

Updates at least one of `displayName`, `bio`, or `mood`. Omitted fields stay unchanged; `null` clears a field. Limits are 80, 500, and 80 characters respectively.

- `200`: updated profile
- `400`: invalid or empty body
- `401`: `UNAUTHORIZED`

### `GET /users/:id`

Returns the safe profile fields of the requested user. A block in either direction hides the profile and returns the same `USER_NOT_FOUND` response as an unknown UUID.

- `200`: profile
- `400`: invalid UUID
- `401`: `UNAUTHORIZED`
- `404`: `USER_NOT_FOUND`

### `POST /users/me/avatar`

Accepts `multipart/form-data` with one `avatar` file. Supported types are JPEG, PNG, and WebP, up to 5 MB. The image is stored in S3-compatible storage and replaces the previous avatar.

- `200`: updated profile
- `400`: `INVALID_AVATAR`
- `401`: `UNAUTHORIZED`
- `413`: `AVATAR_TOO_LARGE`

## User search and friends

Every endpoint below requires `Authorization: Bearer <accessToken>` and an active session. Public user items contain `id`, `login`, nullable `displayName`, `avatarUrl`, `mood`, and `relationship`.

### `GET /users/search?q=&limit=&offset=`

Searches for a literal case-insensitive substring in login or display name. `q` is trimmed and contains 1-80 characters. `limit` defaults to 20 and is capped at 50; `offset` defaults to 0. The current user and users blocked in either direction are excluded. Results are sorted by login and UUID.

- `200`: `{ "items": [...], "limit": 20, "offset": 0, "nextOffset": number | null }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`

`nextOffset` is non-null only when another page exists.

### `POST /friend-requests`

Body: `{ "receiverId": "uuid" }`. Creates at most one pending request for an unordered user pair.

- `201`: `{ "id", "user", "createdAt" }`, where `user.relationship.status` is `outgoing_request`
- `400`: `VALIDATION_ERROR` or `SELF_FRIEND_REQUEST`
- `401`: `UNAUTHORIZED`
- `404`: `USER_NOT_FOUND`
- `409`: `FRIEND_REQUEST_ALREADY_EXISTS` or `FRIEND_REQUEST_NOT_ALLOWED`

`FRIEND_REQUEST_NOT_ALLOWED` covers a block in either direction or an existing friendship.

### `GET /friend-requests/incoming`

- `200`: `{ "items": [{ "id", "user", "createdAt" }] }`; each relationship is `incoming_request`
- `401`: `UNAUTHORIZED`

### `GET /friend-requests/outgoing`

- `200`: `{ "items": [{ "id", "user", "createdAt" }] }`; each relationship is `outgoing_request`
- `401`: `UNAUTHORIZED`

### `DELETE /friend-requests/:id`

Only the request sender can cancel it.

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `FRIEND_REQUEST_NOT_FOUND`

### `POST /friend-requests/:id/accept`

Only the receiver can accept. Friendship creation and request deletion are one transaction.

- `200`: public user item with relationship `friend`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `FRIEND_REQUEST_NOT_FOUND`
- `409`: `FRIEND_REQUEST_NOT_ALLOWED` if either user is blocked

### `POST /friend-requests/:id/reject`

Only the receiver can reject.

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `FRIEND_REQUEST_NOT_FOUND`

### `GET /friends`

- `200`: `{ "items": [...] }`; every item has relationship `friend`
- `401`: `UNAUTHORIZED`

### `DELETE /friends/:userId`

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `FRIENDSHIP_NOT_FOUND`

### `GET /blocked-users`

Returns only users blocked by the authenticated user; this list remains available even though those users are hidden elsewhere.

- `200`: `{ "items": [{ "id", "user", "createdAt" }] }`, where `id` is the block record ID
- `401`: `UNAUTHORIZED`

### `PUT /blocked-users/:userId`

Idempotently creates a block. In one transaction it removes pending requests in both directions and any friendship.

- `200`: `{ "id", "user", "createdAt" }`
- `400`: `VALIDATION_ERROR` or `SELF_BLOCK`
- `401`: `UNAUTHORIZED`
- `404`: `USER_NOT_FOUND`

### `DELETE /blocked-users/:userId`

Unblocking does not restore requests or friendship.

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `BLOCKED_USER_NOT_FOUND`

## Groups

All group endpoints require `Authorization: Bearer <accessToken>` and an active session. Groups are private owner-managed collections: only the owner can create, read, update, delete, or manage memberships. Access to another user's group is always masked as `GROUP_NOT_FOUND`.

A group response is `{ "id", "kind", "name", "memberCount", "permissions", "createdAt", "updatedAt" }`. `memberCount` counts the group's current membership rows. `permissions` contains the required booleans `showStatus`, `showLocation`, `showActivity`, and `showBattery`. New and existing groups deny all four permissions by default. `kind` is one of `family`, `friends`, `colleagues`, `partner`, or `custom`. Names are trimmed and contain 1-80 characters. Kinds are descriptive rather than unique; an owner may create multiple groups with the same kind.

### `POST /groups`

Body: `{ "kind": "family|friends|colleagues|partner|custom", "name": "..." }`.

- `201`: created group
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`

### `GET /groups`

- `200`: `{ "items": [...] }`, containing only groups owned by the authenticated user
- `401`: `UNAUTHORIZED`

### `GET /groups/:id`

- `200`: group
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `GROUP_NOT_FOUND`

### `PATCH /groups/:id`

Body accepts `name`, a complete `permissions` object, or both. At least one field is required; `kind` cannot be changed.

```json
{
  "permissions": {
    "showStatus": true,
    "showLocation": false,
    "showActivity": false,
    "showBattery": false
  }
}
```

- `200`: updated group
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `GROUP_NOT_FOUND`

### `DELETE /groups/:id`

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `GROUP_NOT_FOUND`

### `GET /groups/:id/members`

Returns `{ "items": [{ "id", "user", "createdAt" }] }`, where `id` is the membership ID and `user` contains `id`, `login`, nullable `displayName`, `avatarUrl`, and `mood`.

- `200`: membership list
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `GROUP_NOT_FOUND`

### `PUT /groups/:id/members/:userId`

Idempotently adds a current friend. Repeating the request returns the existing membership. Former friends and all other users cannot be added.

- `200`: membership
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `GROUP_NOT_FOUND` or `FRIENDSHIP_NOT_FOUND`

### `DELETE /groups/:id/members/:userId`

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `GROUP_NOT_FOUND` or `GROUP_MEMBER_NOT_FOUND`

Removing a friendship, including through blocking, automatically removes every membership backed by that friendship.

Protected resource endpoints must enforce these grants on the backend. Owners can always read their own data. For another viewer, a grant exists only while a friendship-backed membership is current and at least one of the owner's groups containing that viewer enables the requested permission.

## Statuses

All status endpoints require `Authorization: Bearer <accessToken>` and an active session. Activity is nullable and, when present, is exactly one of `HOME`, `WORK`, `DRIVING`, `WALKING`, `SLEEPING`, `BUSY`, `FREE`, or `CUSTOM`.

A status response contains `{ "id", "ownerId", "text", "emoji", "mood", "activityType", "image", "visibilityGroupIds", "createdAt", "updatedAt" }`. `image` is null or `{ "url", "contentType", "size" }`; its relative URL is always `/statuses/:id/image` and still requires bearer authentication. S3 object URLs and keys are never returned. `visibilityGroupIds` is an array for the owner and `null` for every other viewer.

Every final status must contain at least one non-null content value among text, emoji, mood, activity, or image. Text, emoji, and mood limits are 1000, 32, and 80 characters. An empty `visibilityGroupIds` array is valid and creates an owner-only status.

### Multipart mutation contract

`POST /statuses` and `PATCH /statuses/:id` use `multipart/form-data` with:

- required text field `metadata`, containing one JSON object;
- optional file field `image`, containing one JPEG, PNG, or WebP image up to 5 MB.

Create metadata accepts optional `text`, `emoji`, `mood`, `activityType`, and `visibilityGroupIds` (defaults to `[]`). PATCH metadata accepts those same fields as independently optional and also accepts `imageAction: "retain" | "remove" | "replace"`. Omitted content and visibility fields remain unchanged. `null` clears a content field. Omitted `imageAction` is `retain`; `replace` requires the image part, while `retain` and `remove` reject an image part.

### `POST /statuses`

- `201`: created status
- `400`: `INVALID_STATUS_METADATA`, `INVALID_STATUS_IMAGE`, `INVALID_STATUS_VISIBILITY`, or `STATUS_CONTENT_REQUIRED`
- `401`: `UNAUTHORIZED`
- `413`: `STATUS_IMAGE_TOO_LARGE`

### `GET /statuses/:id`

The owner can always read the status. Another viewer can read it only when they are a current friend in at least one selected group whose current `showStatus` permission is true. Inaccessible and unknown statuses both return `STATUS_NOT_FOUND`.

- `200`: status
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `GET /users/:id/statuses`

Returns `{ "items": [...] }` ordered newest first. Owners receive all statuses. Other viewers receive only statuses shared through a currently valid group grant. A user blocked in either direction is reported as `USER_NOT_FOUND`.

- `200`: status list
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `USER_NOT_FOUND`

### `PATCH /statuses/:id`

Only the owner can update a status. Unknown and non-owned IDs both return `STATUS_NOT_FOUND`. Visibility replacement, status fields, and media metadata are persisted atomically.

- `200`: updated status
- `400`: invalid metadata/image/visibility or `STATUS_CONTENT_REQUIRED`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`
- `413`: `STATUS_IMAGE_TOO_LARGE`

### `DELETE /statuses/:id`

Only the owner can delete a status. Unknown and non-owned IDs both return `STATUS_NOT_FOUND`.

- `200`: `{ "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `GET /statuses/:id/image`

Returns protected raw JPEG, PNG, or WebP bytes with `Cache-Control: private, no-store`. It applies the same live visibility check as the status endpoint; an absent image is also `STATUS_NOT_FOUND`.

- `200`: binary image bytes
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

## Reactions

All reaction endpoints require an active bearer session and apply the same live visibility rule as `GET /statuses/:id`. Unknown and inaccessible statuses both return `STATUS_NOT_FOUND`. Reaction type is exactly one of `HEART`, `LIKE`, `FIRE`, `LAUGH`, or `SAD`; mobile renders these values as ❤️, 👍, 🔥, 😂, and 😢.

One user has at most one reaction per status. Setting another type atomically replaces the existing type and leaves the total number of reacting users unchanged.

### `PUT /statuses/:id/reaction`

Body: `{ "type": "HEART|LIKE|FIRE|LAUGH|SAD" }`. Creates or replaces the authenticated user's reaction.

- `200`: `{ "statusId", "reactionCount", "viewerReaction" }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `DELETE /statuses/:id/reaction`

Idempotently removes the authenticated user's reaction.

- `200`: `{ "statusId", "reactionCount", "viewerReaction": null }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `GET /statuses/:id/reactions`

Returns `{ "statusId", "reactionCount", "viewerReaction", "items" }`. Each item contains `{ "id", "type", "user", "createdAt", "updatedAt" }`; `user` contains safe `id`, `login`, nullable `displayName`, and nullable `avatarUrl` fields. Reactions from users blocked in either direction relative to the viewer are omitted from both `items` and `reactionCount`. Items are ordered by latest change first.

- `200`: reaction list and summary
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

## Comments

All comment endpoints require an active bearer session and apply the same live visibility rule as `GET /statuses/:id`. Unknown and inaccessible statuses both return `STATUS_NOT_FOUND`. Comment text is trimmed and contains 1-1000 characters. Lists and counts omit comment authors blocked in either direction relative to the viewer.

### `GET /statuses/:id/comments`

Returns `{ "statusId", "commentCount", "items" }` in chronological order. Each item contains `{ "id", "text", "user", "createdAt" }`; `user` contains safe `id`, `login`, nullable `displayName`, and nullable `avatarUrl` fields.

- `200`: comment list and viewer-visible count
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `POST /statuses/:id/comments`

Body: `{ "text": "..." }`. Creates a comment authored by the authenticated user.

- `201`: `{ "statusId", "commentCount", "comment" }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `DELETE /statuses/:statusId/comments/:commentId`

Deletes only the authenticated user's own comment. A status owner cannot delete another user's comment. A missing, mismatched, or non-owned comment returns the same `COMMENT_NOT_FOUND` response.

- `200`: `{ "statusId", "commentCount" }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND` or `COMMENT_NOT_FOUND`

## Status views

Both endpoints require an active bearer session and a UUID status ID. Only opening detail records a view: feed impressions and image requests do not. Author opens are not counted; repeated opens by one user preserve the first timestamp.

### `POST /statuses/:id/view`

Records the authenticated non-owner viewer only while the status is currently visible. No request body. Unknown and inaccessible statuses return `STATUS_NOT_FOUND`.

- `200`: `{ "statusId": "uuid", "success": true }`
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

### `GET /statuses/:id/views`

Only the author may list viewers. Returns `{ "statusId", "viewCount", "items" }`, newest first. Each item contains `{ "id", "user": { "id", "login", "displayName", "avatarUrl" }, "createdAt" }`. Users blocked in either direction relative to the owner are excluded from list and count. Non-owned and unknown statuses return `STATUS_NOT_FOUND`.

- `200`: list and count
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
- `404`: `STATUS_NOT_FOUND`

## Feed

### `GET /feed?limit=&offset=`

Requires `Authorization: Bearer <accessToken>`. Returns the authenticated user's statuses and statuses of current friends that are shared through a selected group with an active membership and `showStatus=true`. A block in either direction excludes the other user's statuses. Results are ordered by `createdAt` and UUID descending.

`limit` defaults to 20 and accepts 1-50; `offset` defaults to 0. The response is `{ "items", "limit", "offset", "nextOffset" }`. `nextOffset` is non-null only when another page exists.

Each item contains the normal status fields plus `{ "author": { "id", "login", "displayName", "avatarUrl" }, "reactionCount", "viewerReaction", "commentCount" }`. Visibility group IDs remain available only on the current user's own items. Reaction and comment counts include rows visible after the viewer's blocklist filtering; `viewerReaction` is the authenticated user's current type or `null`.

- `200`: paginated visible feed
- `400`: `VALIDATION_ERROR`
- `401`: `UNAUTHORIZED`
