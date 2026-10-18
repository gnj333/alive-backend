import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';

import type { Env } from './config/env.js';
import { createDatabase } from './db/client.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { registerCommentRoutes } from './modules/comments/comment.routes.js';
import { registerFeedRoutes } from './modules/feed/feed.routes.js';
import { registerFriendRoutes } from './modules/friends/friend.routes.js';
import { registerGroupRoutes } from './modules/groups/group.routes.js';
import { registerHeartbeatRoutes } from './modules/heartbeat/heartbeat.routes.js';
import { registerHealthRoutes } from './modules/health/health.routes.js';
import { registerLocationRoutes } from './modules/location/location.routes.js';
import { registerOpenApiRoutes } from './modules/openapi/openapi.routes.js';
import { registerNotificationRoutes } from './modules/notifications/notification.routes.js';
import { createPushNotifier } from './modules/notifications/notification.service.js';
import { createMediaStorage } from './modules/media/media.storage.js';
import { registerReactionRoutes } from './modules/reactions/reaction.routes.js';
import { registerSafeWalkRoutes } from './modules/safety/safe-walk.routes.js';
import { registerSosRoutes } from './modules/safety/sos.routes.js';
import { registerRealtime } from './modules/realtime/realtime.js';
import { registerStatusRoutes } from './modules/statuses/status.routes.js';
import { registerUserRoutes } from './modules/users/user.routes.js';
import { registerViewRoutes } from './modules/views/view.routes.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerSwagger } from './plugins/swagger.js';

export async function buildApp(env: Env) {
  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
  }).withTypeProvider<ZodTypeProvider>();
  const database = createDatabase(env.DATABASE_URL);
  const mediaStorage = createMediaStorage({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    bucket: env.S3_BUCKET,
    accessKey: env.S3_ACCESS_KEY,
    secretKey: env.S3_SECRET_KEY,
    publicUrl: env.S3_PUBLIC_URL,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app);

  await app.register(cors, {
    origin: env.CORS_ORIGIN === '*' ? '*' : env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  await registerSwagger(app, env.PORT);
  await app.register(multipart, {
    limits: { files: 1, fileSize: 5 * 1024 * 1024 },
  });
  const authConfig = {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessTtlSeconds: env.JWT_ACCESS_TTL_SECONDS,
    refreshTtlSeconds: env.JWT_REFRESH_TTL_SECONDS,
  };
  const realtime = registerRealtime(app, database.db, authConfig, env.CORS_ORIGIN);
  const notify = createPushNotifier(database.db, app.log);
  await registerAuthRoutes(app, database.db, {
    ...authConfig,
  });
  await registerCommentRoutes(app, database.db, authConfig, realtime, notify);
  await registerFeedRoutes(app, database.db, authConfig);
  await registerFriendRoutes(app, database.db, authConfig, notify);
  await registerGroupRoutes(app, database.db, authConfig);
  await registerHeartbeatRoutes(app, database.db, authConfig);
  await registerLocationRoutes(app, database.db, authConfig, realtime);
  await registerNotificationRoutes(app, database.db, authConfig);
  await registerReactionRoutes(app, database.db, authConfig, realtime, notify);
  await registerSafeWalkRoutes(app, database.db, authConfig, realtime, notify);
  await registerSosRoutes(app, database.db, authConfig, realtime, notify);
  await registerStatusRoutes(app, database.db, authConfig, mediaStorage, realtime);
  await registerUserRoutes(app, database.db, authConfig, mediaStorage);
  await registerViewRoutes(app, database.db, authConfig);
  await registerHealthRoutes(app, database.connection);
  await registerOpenApiRoutes(app);

  app.addHook('onClose', async () => {
    mediaStorage.destroy();
    await database.connection.end();
  });

  return app;
}
