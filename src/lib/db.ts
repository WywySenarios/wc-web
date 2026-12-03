import { Pool, type QueryResult, type QueryResultRow } from "pg";

import { databaseConfig } from "@/lib/config";

let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ ...databaseConfig(), max: 5 });
  }
  return pool;
}

/** Run one parameterized query against the shared pool. */
export async function query<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, values);
}

/** Drain the pool. Tests call this so Vitest can exit. */
export async function closePool(): Promise<void> {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
}
