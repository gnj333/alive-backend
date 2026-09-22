# AGENTS.md — Pulse API

## Purpose

This repository contains the Node.js backend for the Pulse / Alive MVP.

Stack:

- Node.js
- TypeScript
- Fastify
- PostgreSQL
- Drizzle ORM
- Zod
- argon2
- jose
- Socket.IO
- @fastify/multipart
- AWS SDK S3

The React Native application lives in a separate repository.

This backend is a **modular monolith**.

Do not split it into microservices.

---

# 1. General rules

- Optimize for readability and delivery speed.
- Keep code explicit.
- Do not overengineer.
- Do not introduce infrastructure "for later".
- Do not create abstractions before there is a concrete need.
- Keep each module responsible for one domain.
- Prefer boring and predictable code over clever patterns.
- Do not rewrite working modules merely to make them match a preferred pattern.
- Do not add automated tests unless explicitly requested.
- Do not add Redis, queues, Kafka, RabbitMQ, microservices, Kubernetes, Sentry, monitoring, or analytics unless explicitly requested.

---

# 2. TypeScript

Use strict TypeScript.

Do not use `any` unless unavoidable at a third-party boundary.

Prefer `unknown` followed by validation/narrowing.

Avoid unsafe casts:

```ts
value as SomeType
```

when proper typing or Zod validation can establish the type.

Avoid non-null assertions:

```ts
value!
```

unless the invariant is obvious and documented.

Exported functions forming module boundaries should have clear parameter and return types.

Prefer domain-specific types over generic dictionaries such as:

```ts
Record<string, any>
```

Do not duplicate request/domain/database types unnecessarily.

---

# 3. Prefer functions over classes

Default to plain functions and modules.

Good:

```ts
export async function createStatus(input: CreateStatusInput) {
  // ...
}
```

Do not introduce classes merely to imitate enterprise architecture.

Use a class only when it has an actual reason to own lifecycle/state/behavior.

Avoid:

```text
AbstractBaseService
BaseRepository
GenericCrudService<T>
ManagerFactory
```

unless a real use case clearly justifies it.

---

# 4. Module structure

Prefer a module structure similar to:

```text
src/modules/statuses/
├── status.routes.ts
├── status.service.ts
├── status.repository.ts
├── status.schema.ts
├── status.errors.ts
└── status.types.ts
```

Not every module must contain every file.

Create only what the module needs.

Responsibilities:

```text
routes      -> HTTP/Fastify concerns
schema      -> Zod request/response validation
service     -> business/use-case logic
repository  -> database access
types       -> domain/public types
errors      -> domain errors when useful
```

Do not mix all responsibilities into one huge file.

---

# 5. Route handlers must stay thin

A route handler should generally do:

```text
authenticate
→ validate request
→ call service
→ map result to HTTP response
```

Bad:

```ts
app.post('/statuses', async (request, reply) => {
  // 100 lines of permissions, SQL queries,
  // media handling, business rules and socket events
});
```

Good:

```ts
app.post('/statuses', async (request, reply) => {
  const status = await createStatus({
    actorId: request.user.id,
    input: request.body,
  });

  return reply.code(201).send(status);
});
```

Business rules belong in services.

SQL belongs in repositories.

---

# 6. Services

Services implement use cases.

Examples:

```text
registerUser
loginUser
createStatus
addFriend
addGroupMember
updateLocation
startSafeWalk
sendSos
```

Services may coordinate several repositories/modules.

A service must not depend on Fastify request/reply objects.

Bad:

```ts
async function createStatus(request: FastifyRequest)
```

Good:

```ts
async function createStatus(params: {
  actorId: string;
  input: CreateStatusInput;
})
```

This keeps business logic readable and independent from HTTP.

---

# 7. Repositories

Database access belongs in repository/database-layer functions.

Do not write Drizzle queries directly in route handlers.

Prefer:

```ts
const user = await userRepository.findByLogin(login);
```

instead of repeating the same query throughout the codebase.

Repositories should not contain unrelated business rules.

A repository answers questions such as:

```text
find user
insert status
list feed rows
update location
check membership
```

The service decides what those results mean for the use case.

---

# 8. Database style

Database naming:

```text
snake_case
```

TypeScript naming:

```text
camelCase
```

Examples:

```text
password_hash -> passwordHash
created_at    -> createdAt
user_id       -> userId
```

Use UUIDs consistently if the project has chosen UUIDs.

Use timestamps consistently.

Store timestamps in UTC.

Use database constraints for invariants that belong to the database:

- unique login;
- foreign keys;
- not-null requirements;
- unique relationship pairs where applicable.

Do not rely only on application checks for uniqueness.

---

# 9. Migrations

All schema changes go through migrations.

Do not manually edit production-like databases as part of normal development.

Once a migration is considered applied/shared, do not silently rewrite it.

Create a new migration instead.

Keep migrations focused on schema/data migration work.

Do not hide application business logic inside migration files.

---

# 10. Zod validation

Validate external input at the boundary.

This includes:

- request body;
- params;
- query;
- environment variables;
- relevant third-party payloads.

Do not pass an unvalidated request body deep into services.

Example:

```text
HTTP request
→ Zod schema
→ typed input
→ service
```

Do not duplicate the same manual validation logic in multiple routes.

---

# 11. API response style

Keep response shapes predictable.

Do not expose raw database rows automatically if they contain internal fields.

Map entities intentionally.

Never expose:

- password hashes;
- refresh token hashes;
- internal secrets;
- private fields without permission.

Use a consistent error shape.

Example:

```json
{
  "error": {
    "code": "LOGIN_ALREADY_EXISTS",
    "message": "Пользователь с таким логином уже существует"
  }
}
```

---

# 12. Errors

Expected domain errors should be explicit.

Examples:

```text
USER_NOT_FOUND
LOGIN_ALREADY_EXISTS
INVALID_CREDENTIALS
FORBIDDEN
STATUS_NOT_FOUND
NOT_GROUP_MEMBER
```

Do not use raw:

```ts
throw new Error('bad');
```

for expected domain situations.

Use an application/domain error carrying at least:

- code;
- message;
- HTTP status or a mapping to it.

Unexpected errors should reach the central Fastify error handler.

Do not leak stack traces to the client.

---

# 13. Authentication

Passwords:

```text
argon2id
```

Never store plaintext passwords.

Never log passwords.

Use access + refresh session model.

JWT verification belongs in shared auth/Fastify middleware/plugin code.

Do not duplicate token parsing inside every route.

Do not trust:

```text
userId
ownerId
authorId
```

from the request body when the identity must come from the access token.

Example:

Bad:

```ts
createStatus({
  userId: request.body.userId,
});
```

Good:

```ts
createStatus({
  actorId: request.user.id,
});
```

---

# 14. Authorization and privacy

Authorization is always enforced on the backend.

The client is untrusted.

For protected data, check:

- current authenticated user;
- ownership;
- friendship where required;
- group membership;
- group permissions;
- blocklist;
- resource visibility.

Never return sensitive data and rely on React Native to hide it.

Centralize repeated permission rules into clearly named functions.

Example:

```ts
canViewUserLocation(...)
canViewStatus(...)
canViewActivity(...)
```

Do not create one giant universal ACL engine for the MVP.

---

# 15. HTTP routes

Use REST semantics where practical.

Examples:

```http
POST   /auth/register
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout

GET    /users/me
PATCH  /users/me
GET    /users/:id

GET    /feed

POST   /statuses
GET    /statuses/:id
PATCH  /statuses/:id
DELETE /statuses/:id

PUT    /location
GET    /locations
```

Keep endpoint naming consistent.

Avoid action-heavy endpoints when normal HTTP semantics are clearer, but do not contort simple business actions into academically perfect REST.

Readability wins.

---

# 16. Function size and readability

A function should do one understandable job.

If a function requires several screens of scrolling and performs multiple independent steps, split it.

Do not split a simple 20-line function merely to satisfy an arbitrary line limit.

Prefer early returns over deeply nested conditionals.

Bad:

```ts
if (user) {
  if (!blocked) {
    if (hasPermission) {
      // ...
    }
  }
}
```

Prefer:

```ts
if (!user) {
  throw userNotFound();
}

if (blocked) {
  throw forbidden();
}

if (!hasPermission) {
  throw forbidden();
}
```

Keep the happy path easy to read.

---

# 17. Naming

Names should describe domain intent.

Good:

```ts
findUserByLogin
createFriendRequest
canViewLocation
getVisibleFeed
startSafeWalk
```

Avoid vague names:

```ts
process
handleData
doStuff
manager
helper
executeThing
```

Use boolean names such as:

```ts
isBlocked
hasLocationAccess
canViewStatus
```

---

# 18. Comments

Comments explain **why**, not obvious syntax.

Bad:

```ts
// Find user
const user = await findUser(id);
```

Useful:

```ts
// A blocked user must behave as if the profile does not exist to avoid leaking private data.
```

Do not leave commented-out code.

If an architectural decision needs explanation, write it in `docs/decisions.md`.

---

# 19. Database queries

Avoid N+1 queries when a straightforward join/batched query solves the problem.

Do not prematurely optimize every query.

Readable Drizzle queries are preferred.

Raw SQL is acceptable when:

- Drizzle makes the query significantly less clear;
- a PostgreSQL feature requires it;
- performance requires a specific query.

If raw SQL is non-obvious, explain why.

Do not wrap every basic query in a transaction.

Use transactions when multiple writes must succeed or fail together.

---

# 20. Transactions

The use case determines the transaction boundary.

Examples that may require a transaction:

```text
create user + session
accept request + create friendship + remove request
create status + visibility rows
```

Do not start transactions in route handlers.

Keep transaction orchestration in the service/database layer.

Repository functions should work cleanly with the project's chosen transaction approach.

---

# 21. Socket.IO

Socket.IO is part of the same backend process for MVP.

Do not create a separate realtime service.

Do not add Redis adapter.

Persist data first.

Emit events only after the relevant database operation succeeds.

Preferred flow:

```text
HTTP mutation
→ service
→ PostgreSQL commit
→ Socket.IO emit
→ HTTP response / completion
```

or an equivalent ordering that never broadcasts uncommitted state.

Socket events are for delivery, not the authoritative data store.

Authorization applies to sockets too.

Do not broadcast private events globally.

---

# 22. Push notifications

For MVP, send push notifications directly from the backend.

Do not add queues.

Notification failure should not normally roll back the core domain operation unless the product specifically requires that behavior.

Example:

```text
friend request persisted successfully
push provider temporarily fails
```

The friend request should remain created.

Keep provider-specific code behind a small notification module.

---

# 23. Media

For MVP:

- avatar images;
- one image on a status.

Validate:

- content type;
- reasonable file size;
- ownership.

Do not build:

- video transcoding;
- audio processing;
- image worker infrastructure;
- queue-based processing.

Keep storage-specific code in a media/storage module rather than spreading AWS SDK calls through route handlers.

---

# 24. Location

For MVP, store the latest location.

Do not introduce PostGIS unless a current feature actually requires spatial queries.

A simple model is enough:

```text
user_id
latitude
longitude
accuracy
updated_at
```

Location reads must respect privacy rules.

Do not expose historical coordinates unless that feature is explicitly implemented.

---

# 25. Logging

Use Fastify/Pino built-in logging.

Logs should be useful and compact.

Never log:

- password;
- refresh token;
- access token;
- authorization header;
- secret keys.

Do not add a separate monitoring stack.

Avoid excessive debug logs in normal code.

Temporary development logs must be removed before finishing the task.

---

# 26. Environment configuration

Validate environment variables on startup.

Fail fast if required configuration is missing.

Examples:

```text
DATABASE_URL
JWT_ACCESS_SECRET
JWT_REFRESH_SECRET
S3_ENDPOINT
S3_BUCKET
S3_ACCESS_KEY
S3_SECRET_KEY
```

Do not read `process.env` randomly throughout domain code.

Keep environment access centralized.

Never commit secrets.

---

# 27. Dependencies

Before adding a dependency:

1. check whether the current stack already solves the problem;
2. check whether the Node standard library solves it cleanly;
3. add a package only if it meaningfully reduces complexity.

Do not add libraries for tiny helpers.

Avoid overlapping libraries that solve the same problem.

---

# 28. No premature generic abstractions

Avoid creating generic infrastructure like:

```text
BaseRepository<T>
CrudService<T>
UniversalController
GenericEntityMapper
EventBus abstraction
RepositoryFactory
```

for an MVP.

Prefer explicit domain code.

Duplication of a few clear lines is often better than a generic abstraction that obscures behavior.

Refactor only when repeated code becomes a real maintenance problem.

---

# 29. Documentation

After changing API:

update:

```text
docs/api.md
```

After changing database schema:

update:

```text
docs/database.md
```

After a meaningful architecture decision:

update:

```text
docs/decisions.md
```

After finishing a plan item:

update:

```text
docs/progress.md
```

Documentation should describe the current implementation, not an imagined future architecture.

---

# 30. Before completing a task

Run the repository's existing checks.

At minimum:

- TypeScript/build check;
- start backend;
- verify changed endpoints manually;
- apply migrations from a clean/local database when schema changed;
- inspect obvious authorization paths;
- remove unused imports;
- remove dead code;
- remove temporary logs;
- ensure secrets are not committed.

Do not change unrelated files merely to reformat them.

---

# 31. MVP scope guard

Do not add unless explicitly requested:

- Redis;
- BullMQ;
- Kafka;
- RabbitMQ;
- microservices;
- Kubernetes;
- API Gateway;
- Sentry;
- Prometheus;
- OpenTelemetry;
- automated tests;
- Testcontainers;
- event sourcing;
- Elasticsearch;
- PostGIS unless a current feature requires it;
- background workers;
- ML/AI;
- video/audio processing.

Before introducing a new subsystem, ask:

> Is this required to finish the current implementation-plan item?

If not, do not add it.
