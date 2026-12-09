import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closePool, query } from "@/lib/db";
import {
  createSession,
  finishSession,
  listRuns,
  readEvents,
  readMeta,
  readStatus,
} from "@/lib/store";

const requiredEnv = [
  "DATABASE_HOST",
  "DATABASE_PORT",
  "DATABASE_NAME",
  "DATABASE_APP_USERNAME",
  "DATABASE_APP_PASSWORD",
];
const enabled = requiredEnv.every((key) => Boolean(process.env[key]));

describe.skipIf(!enabled)("store", () => {
  const id = `ex-store-${Date.now()}`;

  beforeAll(async () => {
    await query(`INSERT INTO sessions (id, status) VALUES ($1, 'active')`, [
      id,
    ]);

    const first = await query<{ id: string }>(
      `INSERT INTO events (session_id, seq, type)
       VALUES ($1, 0, 'assistant_delta') RETURNING id`,
      [id],
    );
    await query(
      `INSERT INTO event_text (event_id, event_type, body)
       VALUES ($1, 'assistant_delta', 'ex-he')`,
      [first.rows[0].id],
    );

    const second = await query<{ id: string }>(
      `INSERT INTO events (session_id, seq, type)
       VALUES ($1, 1, 'assistant_delta') RETURNING id`,
      [id],
    );
    await query(
      `INSERT INTO event_text (event_id, event_type, body)
       VALUES ($1, 'assistant_delta', 'ex-llo')`,
      [second.rows[0].id],
    );

    const call = await query<{ id: string }>(
      `INSERT INTO events (session_id, seq, type)
       VALUES ($1, 2, 'tool_call') RETURNING id`,
      [id],
    );
    await query(
      `INSERT INTO event_tool_call
         (event_id, event_type, call_id, name, arguments)
       VALUES ($1, 'tool_call', 'ex_call', 'bash', '{"command":"ex-cmd"}')`,
      [call.rows[0].id],
    );

    const result = await query<{ id: string }>(
      `INSERT INTO events (session_id, seq, type)
       VALUES ($1, 3, 'tool_result') RETURNING id`,
      [id],
    );
    await query(
      `INSERT INTO event_tool_result
         (event_id, event_type, call_event_id, started_at, exit_code,
          duration_ms, output, truncated)
       VALUES ($1, 'tool_result', $2, now(), 0, 5, 'ex-out', false)`,
      [result.rows[0].id, call.rows[0].id],
    );

    const end = await query<{ id: string }>(
      `INSERT INTO events (session_id, seq, type)
       VALUES ($1, 4, 'turn_end') RETURNING id`,
      [id],
    );
    await query(
      `INSERT INTO event_turn_end (event_id, event_type, reason)
       VALUES ($1, 'turn_end', 'answer')`,
      [end.rows[0].id],
    );
  });

  afterAll(async () => {
    await query(`DELETE FROM sessions WHERE id = $1`, [id]);
    await closePool();
  });

  it("reads the session", async () => {
    await expect(readMeta(id)).resolves.toMatchObject({
      id,
      status: "active",
    });
    await expect(readStatus(id)).resolves.toBe("active");
  });

  it("lists the session", async () => {
    const runs = await listRuns();
    expect(runs.some((run) => run.id === id)).toBe(true);
  });

  it("reads events in order", async () => {
    const events = await readEvents(id);
    expect(events.map((event) => event.seq)).toEqual([0, 1, 2, 3, 4]);
    expect(events[0]).toMatchObject({
      type: "assistant_delta",
      text: "ex-he",
    });
    expect(events[2]).toMatchObject({
      type: "tool_call",
      id: "ex_call",
      name: "bash",
      args: '{"command":"ex-cmd"}',
    });
    expect(events[3]).toMatchObject({
      type: "tool_result",
      id: "ex_call",
      name: "bash",
      exit: 0,
      output: "ex-out",
    });
    expect(events[4]).toMatchObject({ type: "turn_end", reason: "answer" });
  });

  it("reads events after a sequence", async () => {
    const events = await readEvents(id, 2);
    expect(events.map((event) => event.seq)).toEqual([3, 4]);
  });

  it("creates and finishes a session", async () => {
    const created = `ex-created-${Date.now()}`;
    try {
      await createSession(created);
      await expect(readStatus(created)).resolves.toBe("pending");
      await finishSession(created, "failed");
      const meta = await readMeta(created);
      expect(meta).toMatchObject({
        id: created,
        status: "failure",
        inactivityReason: "failed",
      });
      expect(meta?.inactiveSince).toBeTruthy();
    } finally {
      await query(`DELETE FROM sessions WHERE id = $1`, [created]);
    }
  });

  it("rejects an invalid id", async () => {
    await expect(readMeta("../etc")).rejects.toThrow("invalid run id");
    await expect(createSession("../etc")).rejects.toThrow("invalid run id");
    await expect(finishSession("../etc", "failed")).rejects.toThrow(
      "invalid run id",
    );
  });
});
