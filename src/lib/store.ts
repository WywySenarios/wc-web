import { query } from "@/lib/db";
import { isValidRunId } from "@/lib/session";
import type { HarnessEvent, RunMeta, RunStatus } from "@/lib/types";

export type StoredEvent = HarnessEvent & { seq: number };

interface SessionRow {
  id: string;
  status: RunStatus;
  created_at: Date | string;
  finished_at: Date | string | null;
}

interface EventRow {
  seq: number;
  type: string;
  payload: unknown;
}

const MAX_RUNS = 1000;

function iso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toMeta(row: SessionRow): RunMeta {
  return {
    id: row.id,
    createdAt: iso(row.created_at),
    status: row.status,
    finishedAt: row.finished_at == null ? undefined : iso(row.finished_at),
  };
}

function requireId(id: string): string {
  if (!isValidRunId(id)) throw new Error(`invalid run id: ${id}`);
  return id;
}

export async function listRuns(limit = 100): Promise<RunMeta[]> {
  const bounded = Math.min(Math.max(Math.trunc(limit), 1), MAX_RUNS);
  const result = await query<SessionRow>(
    `SELECT id, status, created_at, finished_at
       FROM sessions
      ORDER BY created_at DESC
      LIMIT $1`,
    [bounded],
  );
  return result.rows.map(toMeta);
}

export async function readMeta(id: string): Promise<RunMeta | null> {
  const result = await query<SessionRow>(
    `SELECT id, status, created_at, finished_at
       FROM sessions
      WHERE id = $1`,
    [requireId(id)],
  );
  const row = result.rows[0];
  return row ? toMeta(row) : null;
}

export async function readStatus(id: string): Promise<RunStatus | null> {
  const result = await query<{ status: RunStatus }>(
    `SELECT status FROM sessions WHERE id = $1`,
    [requireId(id)],
  );
  return result.rows[0]?.status ?? null;
}

/** Insert a session row before its event is published. */
export async function createSession(id: string): Promise<void> {
  await query(`INSERT INTO sessions (id, status) VALUES ($1, 'pending')`, [
    requireId(id),
  ]);
}

/** Mark a session terminal after a failed publish or a harness exit. */
export async function finishSession(
  id: string,
  status: RunStatus,
): Promise<void> {
  await query(
    `UPDATE sessions SET status = $2, finished_at = now() WHERE id = $1`,
    [requireId(id), status],
  );
}

export async function readEvents(
  id: string,
  afterSeq = -1,
): Promise<StoredEvent[]> {
  const result = await query<EventRow>(
    `SELECT seq, type, payload
       FROM events
      WHERE session_id = $1 AND seq > $2
      ORDER BY seq ASC`,
    [requireId(id), afterSeq],
  );
  return result.rows.flatMap((row) => {
    if (!row.payload || typeof row.payload !== "object") return [];
    const event = row.payload as HarnessEvent;
    if (typeof event.type !== "string") return [];
    return [{ ...event, seq: row.seq }];
  });
}
