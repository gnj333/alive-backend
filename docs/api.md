# API

Local base URL: `http://localhost:3000`.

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
