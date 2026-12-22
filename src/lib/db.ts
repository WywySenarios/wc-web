import {
  Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from "pg";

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

/** Run fn inside a transaction, rolling back on any thrown error. */
export async function transaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  let releaseError: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      // Preserve the original error; record this only so the broken client is
      // removed from the pool instead of being reused.
      releaseError =
        rollbackErr instanceof Error
          ? rollbackErr
          : new Error("rollback failed");
      console.warn("transaction rollback failed:", releaseError.message);
    }
    throw err; // according to MDN, the finally block will still run if we throw
  } finally {
    client.release(releaseError);
  }
}

/** Drain the pool. Tests call this so Vitest can exit. */
export async function closePool(): Promise<void> {
  if (!pool) return;
  const current = pool;
  pool = null;
  await current.end();
}
