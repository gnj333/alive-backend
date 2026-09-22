# Decisions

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
