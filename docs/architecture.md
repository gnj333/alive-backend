# Architecture

The backend is a standalone Fastify modular monolith. HTTP routes live in domain modules, shared Fastify configuration lives in `src/plugins`, environment parsing lives in `src/config`, and database setup lives in `src/db`.

PostgreSQL is the only application database. Drizzle ORM owns schema definitions and migrations. The server keeps one PostgreSQL connection pool and closes it during graceful shutdown.

Swagger is generated from the same Zod route schemas that validate and serialize runtime HTTP traffic.

Authentication is contained in `src/modules/auth`: routes handle HTTP mapping, services own registration/session rules, repositories own Drizzle queries, and token helpers own JWT signing and verification. Passwords use Argon2id. Access requests are accepted only while their referenced database session is active.

User profiles follow the same route/service/repository split. Avatar bytes pass through the authenticated API into the small S3 storage module; PostgreSQL stores only the public URL and object key. Local development uses MinIO from the existing Docker Compose stack.

Statuses use the same thin route/service/repository split. Multipart routes parse a JSON metadata field and at most one bounded image, services enforce ownership and final-content invariants, and repository transactions keep status, visibility, and media rows consistent. Status images are private objects streamed through an authenticated endpoint after a live group permission check; avatars remain the only anonymously readable object prefix.

The feed module reads status, author, profile, and optional media data in one paginated query. It reuses the status module's SQL visibility predicate, so feed listing, direct status reads, and protected image reads apply the same live friendship, group permission, status audience, and blocklist rules.

The reactions module reuses that same status visibility check for list, set, replace, and delete operations. PostgreSQL enforces one row per user/status and the feed computes counts and the current viewer's type with correlated subqueries, preserving status pagination without reaction-row duplication.

The comments module follows the same route/service/repository boundary and live status visibility rule. Comment lists are chronological, authors may delete only their own rows, and block relationships filter both lists and correlated feed counts without changing status pagination.
