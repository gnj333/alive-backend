import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as schema from './schema.js';

export function createDatabase(databaseUrl: string) {
  const connection = postgres(databaseUrl, { max: 10 });
  const db = drizzle(connection, { schema });

  return { connection, db };
}

export type Database = ReturnType<typeof createDatabase>['db'];
export type DatabaseTransaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type DatabaseConnection = ReturnType<typeof createDatabase>['connection'];

export async function verifyDatabaseConnection(connection: DatabaseConnection): Promise<void> {
  await connection`select 1`;
}
