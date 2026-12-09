import { query } from "@/lib/db";
import { isValidRunId } from "@/lib/session";
import type {
  HarnessEvent,
  InactivityReason,
  RunMeta,
  RunStatus,
} from "@/lib/types";

export type StoredEvent = HarnessEvent & { seq: number };

interface SessionRow {
  id: string;
  status: RunStatus;
  created_at: Date | string;
  inactive_since: Date | string | null;
  inactivity_reason: InactivityReason | null;
}

type FeedEventType =
  | "assistant_delta"
  | "assistant_message"
  | "tool_call"
  | "tool_result"
  | "error"
  | "turn_end";

interface EventRow {
  seq: number;
  type: FeedEventType;
  text: string | null;
  tool_call_id: string | null;
  tool_name: string | null;
  tool_arguments: string | null;
  result_call_id: string | null;
  result_name: string | null;
  exit_code: number | null;
  duration_ms: number | string | null;
  output: string | null;
  truncated: boolean | null;
  message: string | null;
  turn_end_reason: InactivityReason | null;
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
    inactiveSince:
      row.inactive_since == null ? undefined : iso(row.inactive_since),
    inactivityReason: row.inactivity_reason ?? undefined,
  };
}

function requireId(id: string): string {
  if (!isValidRunId(id)) throw new Error(`invalid run id: ${id}`);
  return id;
}

export async function listRuns(limit = 100): Promise<RunMeta[]> {
  const bounded = Math.min(Math.max(Math.trunc(limit), 1), MAX_RUNS);
  const result = await query<SessionRow>(
    `SELECT id, status, created_at, inactive_since, inactivity_reason
       FROM sessions
      ORDER BY created_at DESC
      LIMIT $1`,
    [bounded],
  );
  return result.rows.map(toMeta);
}

export async function readMeta(id: string): Promise<RunMeta | null> {
  const result = await query<SessionRow>(
    `SELECT id, status, created_at, inactive_since, inactivity_reason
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

/** Roll the session up from a turn reason after a failed publish or exit. */
export async function finishSession(
  id: string,
  reason: InactivityReason,
): Promise<void> {
  await query(
    `UPDATE sessions
        SET status = CASE WHEN $2 = 'answer' THEN 'idle' ELSE 'failure' END,
            inactive_since = now(),
            inactivity_reason = $2
      WHERE id = $1`,
    [requireId(id), reason],
  );
}

function toEvent(row: EventRow): HarnessEvent {
  switch (row.type) {
    case "assistant_delta":
    case "assistant_message":
      return { type: row.type, text: row.text ?? "" };
    case "tool_call":
      return {
        type: "tool_call",
        id: row.tool_call_id ?? undefined,
        name: row.tool_name ?? "",
        args: row.tool_arguments ?? "",
      };
    case "tool_result":
      return {
        type: "tool_result",
        id: row.result_call_id ?? undefined,
        name: row.result_name ?? "",
        exit: row.exit_code ?? undefined,
        duration_ms:
          row.duration_ms == null ? undefined : Number(row.duration_ms),
        output: row.output ?? "",
        truncated: row.truncated ?? false,
      };
    case "error":
      return { type: "error", message: row.message ?? "" };
    case "turn_end":
      return {
        type: "turn_end",
        reason: row.turn_end_reason as InactivityReason,
      };
  }
}

export async function readEvents(
  id: string,
  afterSeq = -1,
): Promise<StoredEvent[]> {
  const result = await query<EventRow>(
    `SELECT seq, type, text, tool_call_id, tool_name, tool_arguments,
            result_call_id, result_name, exit_code, duration_ms, output,
            truncated, message, turn_end_reason
       FROM event_feed
      WHERE session_id = $1 AND seq > $2
      ORDER BY seq ASC`,
    [requireId(id), afterSeq],
  );
  return result.rows.map(
    (row) => ({ ...toEvent(row), seq: row.seq }) as StoredEvent,
  );
}
