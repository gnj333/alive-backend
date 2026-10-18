import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import type { Database } from '../../db/client.js';
import { authenticateAccessToken, bearerToken } from '../auth/auth.guard.js';
import type { AuthTokenConfig } from '../auth/auth.types.js';
import type { Realtime } from '../realtime/realtime.js';
import { errorResponseSchema, locationSchema, locationsSchema, setSharingSchema, sharingSchema, successSchema, updateLocationSchema } from './location.schema.js';
import { changeSharingMode, getLocations, getSharing, stopSharingLocation, updateLocation } from './location.service.js';

export async function registerLocationRoutes(app: FastifyInstance, db: Database, auth: AuthTokenConfig, realtime: Realtime): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const actor = (authorization: string | undefined) => authenticateAccessToken(db, bearerToken(authorization), auth);
  const secured = { tags: ['Location'], security: [{ bearerAuth: [] }] };
  const unauthorized = errorResponseSchema.describe('UNAUTHORIZED');

  typed.put('/location', { schema: {
    ...secured, summary: 'Share current location',
     description: 'Replaces the authenticated user’s last known location only if the supplied revision matches the current enabled sharing mode; background samples require always mode. Never accepts another user’s coordinates.',
    body: updateLocationSchema,
     response: { 200: locationSchema, 400: errorResponseSchema.describe('VALIDATION_ERROR'), 401: unauthorized, 409: errorResponseSchema.describe('LOCATION_SHARING_DISABLED') },
  } }, async (request) => {
    const userId = await actor(request.headers.authorization);
    const location = await updateLocation(db, userId, request.body);
    await realtime.locationUpdated(userId);
    return location;
  });

  typed.get('/location/sharing', { schema: {
    ...secured, summary: 'Get own location sharing mode',
    description: 'Returns off when no sharing preference has been saved; an off mode never has a usable revision.',
    response: { 200: sharingSchema, 401: unauthorized },
  } }, async (request) => {
    const state = await getSharing(db, await actor(request.headers.authorization));
    return { mode: state.mode, revision: state.mode === 'off' ? null : state.revision };
  });

  typed.put('/location/sharing', { schema: {
    ...secured, summary: 'Choose a location sharing mode',
    description: 'Explicit user preference. Off atomically removes the last point and invalidates prior revisions. Always must be selected after OS background permission is granted. Changing modes invalidates all in-flight samples.',
    body: setSharingSchema,
    response: { 200: sharingSchema, 400: errorResponseSchema.describe('VALIDATION_ERROR'), 401: unauthorized },
  } }, async (request) => {
    const userId = await actor(request.headers.authorization);
    if (request.body.mode === 'off') {
      const recipients = await realtime.locationAudience(userId);
      await stopSharingLocation(db, userId);
      await realtime.locationUpdated(userId, recipients);
      return { mode: 'off' as const, revision: null };
    }
    return changeSharingMode(db, userId, request.body.mode);
  });

  typed.delete('/location', { schema: {
    ...secured, summary: 'Stop sharing location',
    description: 'Removes the last known location; further reads cannot return it. Idempotent.',
    response: { 200: successSchema, 401: unauthorized },
  } }, async (request) => {
    const userId = await actor(request.headers.authorization);
    const recipients = await realtime.locationAudience(userId);
    const result = await stopSharingLocation(db, userId);
    await realtime.locationUpdated(userId, recipients);
    return result;
  });

  typed.get('/locations', { schema: {
    ...secured, summary: 'Get visible last known locations',
    description: 'Returns the caller’s location plus current friends granted showLocation through an owned group, with safe profile fields and latest status visible to the caller. Blocked pairs and disabled sharing are excluded.',
    response: { 200: locationsSchema, 401: unauthorized },
  } }, async (request) => getLocations(db, await actor(request.headers.authorization)));
}
