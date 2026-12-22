import type { PoolClient } from "pg";

import { query, transaction } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import type { RunFilters } from "@/lib/filters";
import { isValidRunId } from "@/lib/session";
import { isActive } from "@/lib/status";
import type {
  HarnessEvent,
  InactivityReason,
  RunMeta,
  RunSource,
  RunStatus,
} from "@/lib/types";

export type StoredEvent = HarnessEvent & { seq: number };

interface SessionRow {
  id: string;
  name: string | null;
  status: RunStatus;
  agent: string;
  project: string;
  model: string | null;
  reasoning_effort: string | null;
  source: RunSource;
  parent_session_id: string | null;
  created_at: Date | string;
  inactive_since: Date | string | null;
  inactivity_reason: InactivityReason | null;
}

type FeedEventType =
  | "user_message"
  | "assistant_delta"
  | "assistant_message"
  | "tool_call"
  | "tool_result"
  | "error"
  | "turn_end"
  | "usage";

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
  usage_model: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cached_tokens: number | null;
  reasoning_tokens: number | null;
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
    name: row.name ?? undefined,
    agent: row.agent,
    project: row.project,
    model: row.model ?? undefined,
    reasoningEffort: row.reasoning_effort ?? undefined,
    source: row.source,
    parentSessionId: row.parent_session_id ?? undefined,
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

export async function listRuns(
  filters: RunFilters = {},
  limit = 100,
): Promise<RunMeta[]> {
  const bounded = Math.min(Math.max(Math.trunc(limit), 1), MAX_RUNS);
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (filters.from) {
    values.push(filters.from);
    conditions.push(`created_at >= $${values.length}::date`);
  }
  if (filters.to) {
    values.push(filters.to);
    conditions.push(
      `created_at < ($${values.length}::date + interval '1 day')`,
    );
  }
  if (filters.source) {
    values.push(filters.source);
    conditions.push(`source = $${values.length}`);
  }
  values.push(bounded);
  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await query<SessionRow>(
    `SELECT id, name, status, agent, project, model, reasoning_effort, source,
            parent_session_id, created_at, inactive_since, inactivity_reason
       FROM sessions
       ${where}
      ORDER BY created_at DESC
      LIMIT $${values.length}`,
    values,
  );
  return result.rows.map(toMeta);
}

export async function readMeta(id: string): Promise<RunMeta | null> {
  const result = await query<SessionRow>(
    `SELECT id, name, status, agent, project, model, reasoning_effort, source,
            parent_session_id, created_at, inactive_since, inactivity_reason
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

/** The session does not exist. */
export class SessionNotFoundError extends HttpError {
  constructor(id: string) {
    super(404, "session_not_found", `run not found: ${id}`);
  }
}

/** Another turn is already queued or running, so a message cannot be appended. */
export class SessionBusyError extends HttpError {
  constructor(id: string) {
    super(409, "session_busy", `run ${id} already has a turn in flight`);
  }
}

/** Set a user-chosen name and mark the row as user-named. */
export async function renameConversation(
  id: string,
  name: string,
): Promise<void> {
  requireId(id);
  const result = await query(
    `UPDATE sessions
        SET name = $2,
            name_dirty = true
      WHERE id = $1`,
    [id, name],
  );
  if (result.rowCount === 0) throw new SessionNotFoundError(id);
}

/** Append a user message and bump the shared sequence counter. */
async function insertUserMessage(
  client: PoolClient,
  id: string,
  text: string,
): Promise<void> {
  const seqResult = await client.query<{ seq: number }>(
    `SELECT COALESCE(MAX(seq), -1) + 1 AS seq
       FROM events
      WHERE session_id = $1`,
    [id],
  );
  const event = await client.query<{ id: string }>(
    `INSERT INTO events (session_id, seq, type)
     VALUES ($1, $2, 'user_message')
     RETURNING id`,
    [id, seqResult.rows[0].seq],
  );
  await client.query(
    `INSERT INTO event_text (event_id, event_type, body)
     VALUES ($1, 'user_message', $2)`,
    [event.rows[0].id, text],
  );
}

/** Create a chat and its first user message; the insert trigger wakes a worker. */
export async function createConversation(
  id: string,
  message: string,
  agent: string,
  project: string,
  model: string,
  reasoningEffort = "",
): Promise<void> {
  requireId(id);
  await transaction(async (client) => {
    await client.query(
      `INSERT INTO sessions
         (id, status, agent, project, model, reasoning_effort, source)
       VALUES ($1, 'pending', $2, $3, $4, NULLIF($5, ''), 'manual')`,
      [id, agent, project, model, reasoningEffort],
    );
    await insertUserMessage(client, id, message);
  });
}

/**
 * Append a follow-up message and re-queue the session. Rejects with
 * SessionBusyError while a turn is pending or running.
 */
export async function appendUserMessage(
  id: string,
  message: string,
  agent: string,
  project: string,
  model: string,
  reasoningEffort = "",
): Promise<void> {
  requireId(id);
  await transaction(async (client) => {
    const current = await client.query<{ status: RunStatus }>(
      `SELECT status FROM sessions WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = current.rows[0];
    if (!row) throw new SessionNotFoundError(id);
    if (isActive(row.status)) throw new SessionBusyError(id);

    await insertUserMessage(client, id, message);
    await client.query(
      `UPDATE sessions
          SET status = 'pending',
              agent = $2,
              project = $3,
              model = $4,
              reasoning_effort = NULLIF($5, ''),
              inactive_since = NULL,
              inactivity_reason = NULL,
              worker_id = NULL,
              lease_expires_at = NULL
        WHERE id = $1`,
      [id, agent, project, model, reasoningEffort],
    );
  });
}

export interface SubagentMeta {
  id: string;
  name?: string;
  agent: string;
  status: RunStatus;
  callId?: string;
}

/** List child sessions spawned from parentId, with the parent's tool-call id. */
export async function readSubagents(parentId: string): Promise<SubagentMeta[]> {
  const result = await query<{
    id: string;
    name: string | null;
    agent: string;
    status: RunStatus;
    call_id: string | null;
  }>(
    `SELECT s.id, s.name, s.agent, s.status, c.call_id
       FROM sessions s
       LEFT JOIN event_tool_call c ON c.event_id = s.parent_tool_call_id
      WHERE s.parent_session_id = $1
      ORDER BY s.created_at ASC`,
    [requireId(parentId)],
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name ?? undefined,
    agent: row.agent,
    status: row.status,
    callId: row.call_id ?? undefined,
  }));
}

function toEvent(row: EventRow): HarnessEvent {
  switch (row.type) {
    case "user_message":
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
    case "usage":
      return {
        type: "usage",
        model: row.usage_model ?? undefined,
        prompt_tokens: row.prompt_tokens ?? 0,
        completion_tokens: row.completion_tokens ?? 0,
        cached_tokens: row.cached_tokens ?? undefined,
        reasoning_tokens: row.reasoning_tokens ?? undefined,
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
            truncated, message, turn_end_reason, usage_model, prompt_tokens,
            completion_tokens, cached_tokens, reasoning_tokens
       FROM event_feed
      WHERE session_id = $1 AND seq > $2
      ORDER BY seq ASC`,
    [requireId(id), afterSeq],
  );
  return result.rows.map(
    (row) => ({ ...toEvent(row), seq: row.seq }) as StoredEvent,
  );
}
