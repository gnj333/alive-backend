# Progress

## Реализовано

- Пункт 4: поиск пользователей и полный lifecycle друзей и блокировок.
- Поиск по login/display name поддерживает offset pagination, relationship state и скрывает блокировки в обе стороны.
- Заявки можно отправлять, отменять, принимать и отклонять; принятие атомарно создаёт дружбу.
- Дружбу можно удалить; блокировка атомарно удаляет дружбу и pending-заявки, unblock не восстанавливает их.
- Список собственных блокировок доступен для управления, а заблокированная пара не видит профили друг друга.
- OpenAPI полностью описывает social DTO, query/path/body параметры, auth и основные error responses.
- Пункт 3: профиль пользователя полностью реализован поверх auth-сессий пункта 2.
- Новый пользователь сразу читает профиль с nullable полями и может изменить имя, bio и mood.
- Поддержан просмотр собственного и другого профиля по UUID.
- Avatar загружается multipart-запросом в S3-compatible storage; JPEG/PNG/WebP ограничены 5 MB.
- OpenAPI описывает profile DTO, nullable/optional поля, multipart body и основные ошибки.

## Изменённые таблицы

- `users`
- `sessions`
- `profiles` (`0002_round_william_stryker`)
- `friend_requests` (`0003_oval_justin_hammer`)
- `friendships` (`0003_oval_justin_hammer`)
- `blocked_users` (`0003_oval_justin_hammer`)

## Изменённые endpoint-ы

- `GET /health`
- `GET /docs`
- `GET /openapi.json`
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET /auth/me`
- `GET /users/me`
- `PATCH /users/me`
- `GET /users/:id`
- `POST /users/me/avatar`
- `GET /users/search`
- `POST /friend-requests`
- `GET /friend-requests/incoming`
- `GET /friend-requests/outgoing`
- `DELETE /friend-requests/:id`
- `POST /friend-requests/:id/accept`
- `POST /friend-requests/:id/reject`
- `GET /friends`
- `DELETE /friends/:userId`
- `GET /blocked-users`
- `PUT /blocked-users/:userId`
- `DELETE /blocked-users/:userId`

## Известные ограничения

- `S3_PUBLIC_URL` must be reachable by the mobile device; `localhost` is only suitable for local web/simulator setups.
- Avatar replacement removes the previous object best-effort; a transient delete failure may leave an orphan object.
- Image resizing/cropping on the backend is intentionally outside MVP scope.
- User search uses simple `ILIKE` and returns at most 50 rows per request; this is sufficient for MVP data volumes.
- Unblocking intentionally does not restore deleted friendship or requests.

## Проверено

- Migration `0002_round_william_stryker` applied to local PostgreSQL.
- PostgreSQL and MinIO start from Docker Compose; bucket initialization and public avatar read work.
- Backend TypeScript typecheck and production build pass; API starts successfully.
- Manually verified register, empty profile, PATCH, own/other profile reads, PNG upload, persisted avatar URL and object download.
- Negative cases verified: missing/invalid auth `401`, unknown user `404`, unsupported avatar `400`, oversized avatar `413`.
- `/docs` and `/openapi.json` expose all profile operations; frontend types regenerate successfully.
- Migration `0003_oval_justin_hammer` applied successfully to local PostgreSQL.
- Backend TypeScript typecheck and production build pass after the social graph changes.
- Manually verified with two accounts: search by display name, send/list/accept request, list/delete friendship, block, hidden search/profile, blocked list and unblock.
- `/openapi.json` exposes all 20 current paths; frontend generated types were refreshed from the running backend.

## Следующий пункт

Пункт 5. Не начат.
