# Architecture

The backend is a standalone Fastify modular monolith. HTTP routes live in domain modules, shared Fastify configuration lives in `src/plugins`, environment parsing lives in `src/config`, and database setup lives in `src/db`.

PostgreSQL is the only application database. Drizzle ORM owns schema definitions and migrations. The server keeps one PostgreSQL connection pool and closes it during graceful shutdown.

Swagger is generated from the same Zod route schemas that validate and serialize runtime HTTP traffic.

Authentication is contained in `src/modules/auth`: routes handle HTTP mapping, services own registration/session rules, repositories own Drizzle queries, and token helpers own JWT signing and verification. Passwords use Argon2id. Access requests are accepted only while their referenced database session is active.

User profiles follow the same route/service/repository split. Avatar bytes pass through the authenticated API into the small S3 storage module; PostgreSQL stores only the public URL and object key. Local development uses MinIO from the existing Docker Compose stack.
