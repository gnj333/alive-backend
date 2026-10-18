# Progress

## Реализовано

- Пункт 24: проверен существующий backend location/activity flow на двух аккаунтах с третьим посторонним: consent и ревизия, защищённые координаты, адресное realtime, отзыв доступа и независимые permissions для heartbeat. Исправлений серверного кода не потребовалось.

- Пункт 23: двухаккаунтный status flow проверен с третьим аккаунтом без доступа; существующие backend-проверки видимости статуса, реакций, комментариев, просмотров и адресной realtime-доставки работают без изменений кода.

- Пункт 22: пройден auth/social flow на двух аккаунтах через HTTP и web UI. CORS preflight теперь разрешает используемые клиентом PUT/PATCH/DELETE; скорректирован `memberCount` в GET группы/списка (раньше неявный `id` в подзапросе ссылался на участника вместо группы). Контракт и схема БД не менялись.

- Пункт 21: SOS создаётся явным запросом для друзей из собственных групп Family; получатели и последняя опубликованная точка фиксируются при отправке. Событие можно прочитать отправителю и первоначальному получателю при действующей дружбе и отсутствии блокировки, завершить или отменить — только отправителю. После записи рассылаются Expo push и защищённый Socket.IO ID-event; snapshot остаётся доступен после выключения обычного sharing. OpenAPI актуализирован.

- Пункт 20: аккаунт хранит явный режим передачи (`off`, `foreground`, `always`) и ревизию согласия отдельно от единственной последней точки. Сервер принимает фоновую отправку только при актуальной ревизии и `always`, а при выключении атомарно удаляет точку и уведомляет прежних зрителей. Privacy, дружба и блокировки остаются на защищённом `GET /locations` и Socket.IO.

- Пункт 19: Safe Walk создаётся только при опубликованной точке и выбранных друзьях с текущим `showLocation`. Сессия с наблюдателями сохраняется атомарно; одна активная прогулка на владельца. Владелец завершает её кнопкой «Я пришёл», выбранные наблюдатели получают push и защищённый Socket.IO ID-event. Списки/детали учитывают дружбу, блокировки и актуальную приватность координат.

- Пункт 18: сервер хранит Expo device tokens на уровне активной session и отправляет push после создания заявки, принятия, реакции и комментария. Неудачная доставка не откатывает запись; недействительные устройства удаляются. Типы сообщений Safe Walk/SOS подготовлены в том же notification-модуле для их будущих событий.

- Пункт 17: Family Dashboard на mobile собирает данные из существующих защищённых group/status/heartbeat/location endpoints; backend API и серверная модель приватности не менялись.

- Пункт 16: Activity Screen использует существующие privacy-filtered status и heartbeat API; серверный код не менялся.

- Пункт 15: серверный Digital Heartbeat сохраняет последнее время активности, последнего location update и nullable заряд; location PUT обновляет время в одной транзакции с точкой. Состояние ACTIVE/RECENTLY_ACTIVE/INACTIVE/UNKNOWN вычисляется по времени сервера. Чтение независимо применяет showActivity/showLocation/showBattery и скрывает данные без grants за 404.

- Пункт 14: `GET /locations` включает безопасные поля профиля и последний статус, видимый именно запрашивающему; статус и координаты проверяются независимо по своим permissions. Socket.IO `location:updated` после PUT доставляется только текущей разрешённой аудитории, после DELETE — аудитории до удаления для очистки маркера. Событие содержит только userId, не координаты.

- Пункт 13: `PUT /location` сохраняет одну последнюю координату владельца; `DELETE /location` выключает sharing и удаляет точку, `GET /locations` отдаёт только свои и актуально разрешённые координаты друзей. Privacy проверяется одним SQL-предикатом с friendship, membership, `showLocation` и block в обе стороны. Runtime Zod/OpenAPI описывает поля и ошибки.

- Пункт 12: Socket.IO на том же HTTP-сервере Fastify, handshake с проверкой access JWT и активной session; доступ к событиям статуса определяется текущим SQL privacy predicate. После успешных REST mutations отправляются `status:new/updated/deleted`, `reaction:changed`, `comment:new/deleted` с одним statusId. При изменении visibility бывшая аудитория получает ID для удаления недоступного контента; при удалении аудитория фиксируется до удаления.

- Пункт 11: отдельная фиксация открытия status detail; обычный `GET /statuses/:id` и feed не создают просмотры. Один пользователь учитывается один раз на статус, собственные открытия автора не учитываются.
- Только автор получает список просмотревших с безопасными данными профиля; просмотр требует актуальной видимости статуса, не принадлежащие автору и скрытые статусы маскируются под `STATUS_NOT_FOUND`.
- Block в обе стороны исключает ранее записанных зрителей из списка и счётчика; уникальный индекс предотвращает дубли при конкурентных запросах.
- Пункт 10: comments для доступных статусов с добавлением, chronological list и удалением только собственного комментария.
- Все comment operations повторяют live status visibility и маскируют недоступный status через `STATUS_NOT_FOUND`; чужой comment нельзя удалить даже владельцу status.
- Comment list DTO содержит safe user profile fields, а block-связь в любую сторону исключает автора из списка и viewer-specific count.
- Feed возвращает реальный privacy-aware `commentCount` через correlated subquery без дублирования status rows.
- Пункт 9: реакции `HEART`, `LIKE`, `FIRE`, `LAUGH`, `SAD` для доступных статусов.
- Один пользователь имеет одну активную реакцию на status; повторный `PUT` атомарно заменяет тип, а `DELETE` идемпотентно снимает реакцию.
- Reaction list содержит безопасные данные пользователя, итоговый count и реакцию текущего viewer; все операции повторяют live status visibility, маскируют недоступный status через `STATUS_NOT_FOUND` и исключают reactor-ов с block-связью к viewer.
- Feed возвращает реальный `reactionCount` и nullable `viewerReaction` без one-to-many join, поэтому pagination не дублирует строки.
- Пункт 8: paginated `GET /feed` для собственных и доступных статусов друзей.
- Feed item содержит автора, status content/media, время публикации и нулевые до пунктов 9/10 reaction/comment counts.
- Один общий SQL privacy predicate применяется к feed, прямому status read и protected image; он учитывает status visibility, актуальные friendship/membership, `showStatus` и blocklist в обе стороны.
- Offset pagination использует `limit` 1-50, стабильную сортировку `createdAt DESC, id DESC` и nullable `nextOffset`.
- Feed endpoint полностью описан runtime Zod/OpenAPI schemas.
- Пункт 7: полный backend lifecycle статуса: создание, прямое чтение, список пользователя, частичное изменение и удаление.
- Status поддерживает text, emoji, mood, точный activity enum и одно JPEG/PNG/WebP изображение до 5 MB; пустой status отклоняется.
- Multipart mutations используют JSON-строку `metadata` и optional `image`; PATCH явно поддерживает retain/remove/replace и omitted fields.
- Пустая status visibility разрешена как owner-only. Для остальных status доступен только через выбранную группу с актуальными friendship, membership и `showStatus=true`.
- Status image остаётся private и читается только через защищённый `GET /statuses/:id/image`; owner-only visibility IDs скрыты от других viewers как `null`.
- Все status routes и ошибки полностью описаны runtime Zod/OpenAPI schemas.
- Пункт 6: privacy permissions для каждой группы: `showStatus`, `showLocation`, `showActivity`, `showBattery`.
- Новые и существующие группы используют безопасные `false` defaults; владелец атомарно обновляет полный набор через `PATCH /groups/:id`.
- Group DTO во всех ответах содержит актуальный `permissions`, полностью описанный runtime Zod/OpenAPI-схемой.
- Централизованные backend-проверки `canViewUserStatus`, `canViewUserLocation`, `canViewUserActivity` и `canViewUserBattery` учитывают владельца, актуальное членство и friendship pair; при нескольких группах достаточно одного grant.
- Пункт 5: группы пользователей и управление их участниками.
- Группа имеет стабильный тип `family`, `friends`, `colleagues`, `partner` или `custom`, изменяемое название и принадлежит создавшему её пользователю.
- Владелец может создать, получить, переименовать и удалить группу, а также добавить, удалить и получить список участников.
- Добавить в группу можно только текущего друга; удаление дружбы или блокировка автоматически удаляет связанное членство.
- Чужие группы скрываются за `GROUP_NOT_FOUND`, а OpenAPI полностью описывает group DTO, membership DTO, параметры, auth и основные ошибки.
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

- Пункт 24: нет; миграции не нужны.

- Пункт 23: нет, миграции не требуются.

- Пункт 22: нет, миграции не требуются.

- `sos_events` (`0015_workable_magneto`): получатели, состояние, snapshot точки и timestamps; миграция применена.

- `location_sharing` (`0014_conscious_slyde`): режим, ревизия и время изменения; ранее опубликованные точки перенесены в foreground. Миграция применена.

- `safe_walk_sessions`, `safe_walk_observers` (`0013_natural_warpath`): сессии, уникальная активная на владельца, снимок наблюдателей и каскадные FK; миграция применена.

- `push_tokens` (`0012_quick_boomer`): уникальный токен, пользователь, session и timestamps; миграция применена.

- Пункт 17: изменений нет, миграции не требуются.

- Пункт 16: изменений нет.

- `user_heartbeats` (`0011_volatile_nighthawk`): одна запись на пользователя, nullable timestamps и заряд с CHECK 0..100.

- Пункт 14: изменений таблиц и migrations нет.

- `user_locations` (`0010_loving_infant_terrible`): один ряд на пользователя, координаты с CHECK, nullable accuracy и время последнего обновления.

- Пункт 12: изменений схемы БД нет.

- `status_views` (`0009_flawless_triathlon`)
- `users`
- `sessions`
- `profiles` (`0002_round_william_stryker`)
- `friend_requests` (`0003_oval_justin_hammer`)
- `friendships` (`0003_oval_justin_hammer`)
- `blocked_users` (`0003_oval_justin_hammer`)
- `groups` (`0004_ordinary_human_cannonball`)
- `group_members` (`0004_ordinary_human_cannonball`)
- `groups`: privacy columns (`0005_keen_morlun`)
- `statuses` (`0006_heavy_sue_storm`)
- `status_visibility` (`0006_heavy_sue_storm`)
- `status_media` (`0006_heavy_sue_storm`)
- `status_reactions` (`0007_naive_crusher_hogan`)
- `status_comments` (`0008_elite_calypso`)

## Изменённые endpoint-ы

- Пункт 24: нет; OpenAPI-контракт не менялся.

- Пункт 23: нет; текущий OpenAPI-контракт сохранён.

- Пункт 22: новых endpoint-ов нет; исправлен счётчик в ответах `GET /groups`, `GET /groups/:id`, `POST/PATCH /groups` и browser CORS для PUT/PATCH/DELETE.

- `POST /sos`, `GET /sos`, `GET /sos/:id`, `PATCH /sos/:id`; realtime `sos:changed` с eventId.

- `GET /location/sharing`, `PUT /location/sharing`; `PUT /location` теперь требует `revision` и `source`, отклоняет устаревшую/фоновую отправку без режима 409. `DELETE /location` дополнительно выключает режим.

- `POST /safe-walks`, `GET /safe-walks`, `GET /safe-walks/:id`, `POST /safe-walks/:id/finish` (Zod/Swagger); Socket.IO `safe-walk:changed` c одним sessionId.

- `PUT /push-tokens`, `DELETE /push-tokens` (Zod/OpenAPI); `POST /auth/logout` дополнительно удаляет токены отозванной session без изменения контракта.

- Пункт 17: новых и изменённых endpoint-ов нет; используются `GET /groups`, `GET /groups/:id/members`, `GET /users/:id/statuses`, `GET /users/:id/heartbeat`, `GET /locations`.

- Пункт 16: изменений нет; mobile читает `GET /users/:id/statuses` и `GET /users/:id/heartbeat`.

- `PUT /heartbeat`, `GET /users/:id/heartbeat` (runtime Zod/OpenAPI). `PUT /location` дополнительно записывает heartbeat без изменения HTTP-контракта.

- `GET /locations`: дополнен DTO профиля и видимого статуса; `PUT /location`, `DELETE /location`: отправка защищённого `location:updated` после записи.

- `PUT /location`, `GET /locations`, `DELETE /location`.

- HTTP endpoints не добавлены; Socket.IO handshake на `/socket.io/`, события описаны в `docs/api.md`.

- `POST /statuses/:id/view`
- `GET /statuses/:id/views`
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
- `POST /groups`
- `GET /groups`
- `GET /groups/:id`
- `PATCH /groups/:id`
- `DELETE /groups/:id`
- `GET /groups/:id/members`
- `PUT /groups/:id/members/:userId`
- `DELETE /groups/:id/members/:userId`
- `POST /statuses`
- `GET /statuses/:id`
- `GET /users/:id/statuses`
- `PATCH /statuses/:id`
- `DELETE /statuses/:id`
- `GET /statuses/:id/image`
- `GET /feed`
- `GET /statuses/:id/reactions`
- `PUT /statuses/:id/reaction`
- `DELETE /statuses/:id/reaction`
- `GET /statuses/:id/comments`
- `POST /statuses/:id/comments`
- `DELETE /statuses/:statusId/comments/:commentId`

## Известные ограничения

- Пункт 24: нативный GPS/permission и внешний вид экрана карты проверяются только на устройстве/эмуляторе; здесь выполнен реальный REST/Socket.IO сценарий и сборка mobile.

- Пункт 23: после изменения permissions/членства/дружбы уже открытая лента другого клиента может хранить прежние карточки до повторного открытия, ручного обновления или reconnect; прямой HTTP-доступ к ним отзывается сразу. Нативное взаимодействие на устройстве в этом окружении не проверялось.

- Отправка Expo push на физическое устройство и жест удержания/карта в нативном приложении требуют development build и устройства. SOS сохраняет только последнюю уже опубликованную точку на момент отправки; без точки событие отправляется с `location: null`. Доставка socket/push не гарантируется offline-клиенту, событие доступно через REST после входа.

- Частота фоновых координат определяется ОС. При принудительном закрытии, отсутствии сети, энергосбережении и отключении геолокации новая точка не гарантируется; последняя разрешённая точка остаётся с timestamp до выключения sharing. Нативный end-to-end в фоне требует iOS/Android development builds на устройствах, в текущем окружении недоступных.

- Реальную доставку Expo push на устройство можно подтвердить только в нативной сборке на физическом устройстве с настроенным EAS project ID и push credentials.
- Safe Walk показывает последнюю точку только при действующем location sharing и permission; обновления идут лишь пока приложение отправителя активно. История маршрута и push при отсутствии токена не сохраняются.

- Активность отмечается только при активном приложении или при отправке location; отсутствие сети или battery sensor приводит к пропуску сигнала / nullable заряду. Историческое время location update сохраняется после отключения sharing, координаты не раскрываются через heartbeat.

- Права доступа к местоположению переоцениваются при REST чтении и при обновлении/отключении координат. Изменение privacy в другой группе без новой точки от отправителя отразится на карте после ручного обновления/повторного открытия/reconnect.

- Хранится только последняя точка. Если устройство не может определить координаты, включение sharing не завершается.

- События не сохраняются для offline-клиентов: после reconnect клиент перечитывает ленту. Проверка активных подключений и privacy при отправке рассчитана на один backend-процесс MVP.

- Список зрителей без pagination рассчитан на MVP-объёмы; исторический факт просмотра сохраняется после отзыва разрешения (но блок скрывает запись для автора).
- `S3_PUBLIC_URL` must be reachable by the mobile device; `localhost` is only suitable for local web/simulator setups.
- Avatar replacement removes the previous object best-effort; a transient delete failure may leave an orphan object.
- Image resizing/cropping on the backend is intentionally outside MVP scope.
- User search uses simple `ILIKE` and returns at most 50 rows per request; this is sufficient for MVP data volumes.
- Unblocking intentionally does not restore deleted friendship or requests.
- Group lists and member lists are unpaginated for MVP volumes.
- User-specific status lists remain unpaginated; the main feed has offset pagination.
- Offset pagination can shift if new statuses are created between page requests; this tradeoff is accepted for MVP volumes.
- Reactions are REST-only in пункте 9; another client sees changes after refresh/reopen until Socket.IO is added in пункте 12.
- Comments are REST-only in пункте 10; another client sees changes after refresh/reopen until Socket.IO is added in пункте 12.
- Comment lists are intentionally unpaginated for MVP volumes, and editing comments is outside пункт 10.
- Status object cleanup after replace/delete is best-effort; a storage failure may leave an orphan object but never exposes it publicly.

## Проверено

- Пункт 24: backend `npm run typecheck`, `npm run build`, запуск на 3324; health/docs/openapi отвечают 200. На A/B/C проверены 409 до включения sharing и после выключения со старой ревизией, публикация и обновление одной точки, получение/удаление маркера по realtime у B и отсутствие доступа у C, отзыв showLocation, showActivity и showBattery, nullable и нулевой заряд, списки группы/участников и доступность status API. Новых migrations/API нет.

- Пункт 23: `npm run typecheck`, `npm run build`, запущен API на 3323; `/health`, `/docs`, `/openapi.json` — 200. На A/B/C вручную через REST и Socket.IO: создание owner-only и доступного статуса, включение/отзыв showStatus, лента и прямой доступ, редактирование visibility, удаление, постановка/замена/удаление реакции, добавление/удаление комментария, уникальный просмотр, удаление участника и дружбы, block. B получил события создания, изменения, удаления, реакций и комментариев; C не получил ничего. После reconnect B прочитал актуальную ленту; скрытые/удалённые статусы возвращают 404. Схема БД/API не менялась.

- Пункт 22: backend `npm run typecheck`, `npm run build`, сервер на 3322, `/health`, `/docs`, `/openapi.json` — 200. На двух новых аккаунтах вручную через HTTP: register → auth/me → refresh (старый refresh отвергается) → logout (access отозван) → login → profile PATCH/GET → поиск → friend request → incoming/outgoing → accept → friends → Family create → add/list member → включение четырёх privacy grants. Другой аккаунт не может читать/изменять чужую группу (404). Дополнительно Chrome подтвердил браузерный PATCH профиля, создание/добавление участника и сохранение permissions после исправления preflight; GET /groups показывает memberCount=1 после добавления. Изменений схемы и миграций нет.

- Пункт 21: миграция `0015` применена к PostgreSQL; backend typecheck/build, запущенный API на 3299, `/health`, `/docs`, `/openapi.json` — 200. Два семейных аккаунта и посторонний через REST и Socket.IO: без получателей 409; без точки SOS 201 с null; после публикации точки SOS 201, B получил `sos:changed`, прочитал точку, C получил 404, B не смог завершить событие. После выключения sharing B по-прежнему видит исходный snapshot; A завершил SOS, повторное закрытие — 409; после блокировки B получает 404. OpenAPI schema перегенерирована на mobile. Реальная push-доставка не проверялась без устройства.

- Пункт 20: `0014` применена к PostgreSQL; backend TypeScript/build, сервер 3260, `/health`, `/docs`, `/openapi.json` отвечают 200. Два новых аккаунта через HTTP: off отвергает точку (409), foreground принимает foreground, отвергает background (409), друг без grant не видит; после принятия заявки и включения showLocation B видит точку, `always` принимает background, старая ревизия получает 409; выключение удаляет точку для B, повторная фоновая отправка получает 409. Дополнительно проверено: после logout старая session не может отправить фоновую точку (401). Нативное GPS и фоновые разрешения проверить без устройств нельзя.

- Пункт 19: `0013` применена к локальному PostgreSQL; backend TypeScript/build, сервер на 3251, `/health`, `/docs`, `/openapi.json` — 200. Три аккаунта и Socket.IO: отсутствие location 409, чужой/дублирующийся observer отклонён, A начинает прогулку, B получает realtime, видит точку, C получает 404, второй старт 409; завершение доступно только A, B видит результат, отключение sharing скрывает точку при сохранении metadata, block скрывает session. Push-переход на физическом устройстве не проверен.

- Пункт 18: миграция 0012 применена; backend typecheck/build и запуск на 3241, `/docs` и `/openapi.json` отвечают 200. Два аккаунта через HTTP: неавторизованная/невалидная регистрация 401/400, регистрация устройства 200, заявка 201, принятие 200, отвязка 200, logout 200 и повторная регистрация старой session 401. С фальшивым токеном подтверждена отправка в Expo и удаление `DeviceNotRegistered` без отката заявки; через Family-группу также прошли реакция 200 и комментарий 201. Доставка на реальное устройство не проверена.

- Пункт 17: backend typecheck/build и запуск на 3231; `/health`, `/docs`, `/openapi.json` — 200. На четырёх аккаунтах вручную проверены Family с двумя участниками, видимость статуса/активности/заряда/местоположения у разрешённого друга, статус без других сигналов у друга с частичными grants, недоступность группы (404) и координат постороннему. Миграций и изменений OpenAPI нет.

- Пункт 16: backend typecheck/build и запуск на 3230 успешны; `/health`, `/docs`, `/openapi.json` — 200. На трёх новых аккаунтах подтверждены owner read, статус только при `showStatus`, heartbeat только при `showActivity`/`showBattery` и отсутствие данных у постороннего. Миграции не требуются.

- Пункт 15: миграция `0011` применена; backend typecheck/build, `/health`, `/docs`, `/openapi.json` — успешно. Три новых аккаунта через REST: чужой без grant получает 404, разрешённый друг видит активность без батареи/местоположения, после location update lastActiveAt меняется, при переключении grants видит только время location и заряд; nullable батарея и невалидный процент (400) проверены. OpenAPI-типы клиента перегенерированы.

- Пункт 14: backend TypeScript и build проходят; `/health`, `/docs`, `/openapi.json` отвечают 200. Ручной сценарий с тремя аккаунтами и двумя Socket.IO-клиентами: A делится точкой, B видит профиль и marker, C не видит и не получает событие; обновление координат B получает без перезапуска, снятие permission исключает B из REST и realtime, отключение sharing рассылает ID прежнему зрителю для удаления маркера.

- Пункт 13: `npm run typecheck`, `npm run build`, `npm run db:migrate` проходят; сервер запущен на 3215, `/health`, `/docs`, `/openapi.json` отвечают 200. Три новых аккаунта: A публикует точку, B видит её при friendship + membership + `showLocation`, C не видит; отзыв permission сразу скрывает, повторный PUT заменяет координату без истории, некорректные координаты получают 400, DELETE скрывает точку и повторяется идемпотентно. Блокировка со стороны B сразу отзывает доступ.

- Пункт 12: `npm run typecheck`, `npm run build`, миграции (изменений таблиц нет); backend на порту 3214 отдаёт `/health` после запуска PostgreSQL. Двухклиентский Socket.IO сценарий с третьим посторонним аккаунтом: create, reaction, comment, их удаление, изменение visibility и удаление статуса; события получают только актуальные зрители, отзыв доступа уведомляет бывшего зрителя ID без данных статуса.

- Миграция `0009_flawless_triathlon` применена к локальному PostgreSQL; backend typecheck/build проходят, API запущен на `3213` и `/health`, Swagger UI, `/openapi.json` отвечают успешно.
- Вручную через HTTP с тремя аккаунтами проверены: detail GET без записи, B открывает A status дважды и отображается один раз, собственное открытие A игнорируется, B и посторонний C не читают список, C не записывает просмотр, блокировка B немедленно скрывает его из списка и запрещает новый доступ.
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
- Migration `0004_ordinary_human_cannonball` applied successfully to local PostgreSQL.
- Backend TypeScript typecheck and production build pass after the group changes; the API starts on port `3201` and reports a connected database.
- Manually verified with three accounts: create Family, trim its name, add/list/remove/re-add a friend, rename and delete groups, reject a non-friend, and hide the group from another user.
- Swagger UI loads, `/openapi.json` exposes all group operations, and frontend types regenerate from that running schema.
- Migration `0005_keen_morlun` applied successfully to local PostgreSQL; backend typecheck and production build pass.
- Manually verified Family with all grants and Friends with status-only access: all four backend checks return the expected matrix, and a direct attempt to update another owner's permissions returns `404`.
- `/openapi.json` exposes required group permission fields and the updated PATCH body; mobile types regenerate from the running backend.
- Migration `0006_heavy_sue_storm` applied successfully to local PostgreSQL; it contains only the status enum, three status tables, constraints, foreign keys, and indexes.
- Backend TypeScript typecheck and production build pass after the status implementation; API starts on port `3203`, Swagger UI and `/openapi.json` return `200`.
- Manually verified with three accounts: create a status with image for one Family group, owner/member reads, hidden outsider, protected image read, non-owner PATCH/DELETE rejection, immediate permission revocation, owner update with image removal, own status list and deletion.
- Existing migrations apply successfully; item 8 requires no database schema changes.
- Backend typecheck and production build pass; API starts on port `3204`, Swagger UI/OpenAPI are available, and frontend types regenerate from the runtime schema.
- Manually verified with three new accounts: Family friendship and `showStatus`, two publications visible to owner/member, empty outsider feed, direct outsider `404 STATUS_NOT_FOUND`, author/counter DTO fields, and two `limit=1` pages without duplicates.
- Migration `0007_naive_crusher_hogan` applied successfully to local PostgreSQL; backend typecheck and production build pass, and the final API starts on port `3206` with connected PostgreSQL.
- The complete migration chain through `0007` applies successfully to a separate clean local PostgreSQL database.
- Manually verified with three new accounts: initial zero summary, `HEART`, replacement with `FIRE` while count remains one, owner reaction list, viewer/owner feed summaries, outsider `404 STATUS_NOT_FOUND`, and reaction deletion back to zero.
- Manually verified block privacy through a third viewer: the reactor is present before block and omitted from both reaction list and feed count immediately after a block in either direction.
- Runtime `/openapi.json` exposes all three reaction operations and the updated feed schema; frontend generated types regenerate from it successfully.
- Swagger UI loads successfully from `/docs` on the item-9 backend.
- Migration `0008_elite_calypso` applied successfully to local PostgreSQL; the complete migration chain through `0008` also applies to a separate clean database.
- Backend typecheck and production build pass; the final API starts on port `3207`, connects to PostgreSQL, serves Swagger UI, and exposes all three comment operations in `/openapi.json`.
- Manually verified with three new accounts: empty list, create with server trimming, chronological owner read, owner/commenter feed count, outsider list/create denial, owner denial when deleting another user's comment, author deletion and canonical zero count.
- Manually verified block privacy: a newly blocked commenter disappears immediately from the owner's comment list and feed count, while the former friend loses direct status/comment access.

## Следующий пункт

Пункт 24 завершён. Следующий по плану — пункт 25; в рамках текущей работы не начат.
