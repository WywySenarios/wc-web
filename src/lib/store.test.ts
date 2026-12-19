import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closePool, query } from "@/lib/db";
import {
  appendUserMessage,
  createConversation,
  listRuns,
  readEvents,
  readMeta,
  readStatus,
  readSubagents,
  renameConversation,
  SessionBusyError,
  SessionNotFoundError,
} from "@/lib/store";

const enabled = process.env.WC_TEST_DATABASE === "1";

describe.skipIf(!enabled)("store", () => {
  const id = `ex-store-${Date.now()}`;

  beforeAll(async () => {
    await query(
      `INSERT INTO sessions (id, status, project, worker_id, lease_expires_at)
       VALUES ($1, 'active', 'fuse-test-project', 'ex-worker', now() + interval '90 seconds')`,
      [id],
    );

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
      agent: "scribe",
      project: "fuse-test-project",
      source: "manual",
    });
    await expect(readStatus(id)).resolves.toBe("active");
  });

  it("lists the session", async () => {
    const runs = await listRuns();
    const run = runs.find((candidate) => candidate.id === id);
    expect(run?.agent).toBe("scribe");
    expect(run?.project).toBe("fuse-test-project");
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

  it("creates a conversation with its first message", async () => {
    const created = `ex-created-${Date.now()}`;
    try {
      await createConversation(
        created,
        "ex-hello",
        "reviewer",
        "wc",
        "ex-model",
        "none",
      );
      await expect(readStatus(created)).resolves.toBe("pending");
      await expect(readMeta(created)).resolves.toMatchObject({
        agent: "reviewer",
        project: "wc",
        model: "ex-model",
        reasoningEffort: "none",
      });
      await expect(readEvents(created)).resolves.toEqual([
        { type: "user_message", text: "ex-hello", seq: 0 },
      ]);
    } finally {
      await query(`DELETE FROM sessions WHERE id = $1`, [created]);
    }
  });

  it("appends a follow-up message and requeues an idle session", async () => {
    const chat = `ex-append-${Date.now()}`;
    try {
      await query(
        `INSERT INTO sessions (id, status, project, inactive_since, inactivity_reason)
         VALUES ($1, 'idle', 'fuse-test-project', now(), 'answer')`,
        [chat],
      );
      await appendUserMessage(
        chat,
        "ex-next",
        "reviewer",
        "wc",
        "ex-model",
        "high",
      );
      await expect(readStatus(chat)).resolves.toBe("pending");
      await expect(readMeta(chat)).resolves.toMatchObject({
        agent: "reviewer",
        project: "wc",
        model: "ex-model",
        reasoningEffort: "high",
      });
      await expect(readEvents(chat)).resolves.toEqual([
        { type: "user_message", text: "ex-next", seq: 0 },
      ]);
    } finally {
      await query(`DELETE FROM sessions WHERE id = $1`, [chat]);
    }
  });

  it("reads usage events", async () => {
    const usage = `ex-usage-${Date.now()}`;
    try {
      await query(
        `INSERT INTO sessions (id, status, project)
         VALUES ($1, 'pending', 'fuse-test-project')`,
        [usage],
      );
      const event = await query<{ id: string }>(
        `INSERT INTO events (session_id, seq, type)
         VALUES ($1, 0, 'usage') RETURNING id`,
        [usage],
      );
      await query(
        `INSERT INTO event_usage
           (event_id, event_type, model, prompt_tokens, completion_tokens, cached_tokens)
         VALUES ($1, 'usage', 'ex-model', 12, 5, 2)`,
        [event.rows[0].id],
      );
      const events = await readEvents(usage);
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        type: "usage",
        model: "ex-model",
        prompt_tokens: 12,
        completion_tokens: 5,
        cached_tokens: 2,
        seq: 0,
      });
    } finally {
      await query(`DELETE FROM sessions WHERE id = $1`, [usage]);
    }
  });

  it("rejects a message while a turn is active", async () => {
    const busy = `ex-busy-${Date.now()}`;
    try {
      await query(
        `INSERT INTO sessions (id, status, project, worker_id, lease_expires_at)
         VALUES ($1, 'active', 'fuse-test-project', 'ex-worker', now() + interval '90 seconds')`,
        [busy],
      );
      await expect(
        appendUserMessage(
          busy,
          "ex-next",
          "scribe",
          "fuse-test-project",
          "ex-model",
        ),
      ).rejects.toBeInstanceOf(SessionBusyError);
    } finally {
      await query(`DELETE FROM sessions WHERE id = $1`, [busy]);
    }
  });

  it("renames a conversation and marks it user-named", async () => {
    const chat = `ex-rename-${Date.now()}`;
    try {
      await query(
        `INSERT INTO sessions (id, status, project, inactive_since, inactivity_reason)
         VALUES ($1, 'idle', 'fuse-test-project', now(), 'answer')`,
        [chat],
      );
      await renameConversation(chat, "ex-name");
      await expect(readMeta(chat)).resolves.toMatchObject({ name: "ex-name" });
      const row = await query<{ name: string; name_dirty: boolean }>(
        `SELECT name, name_dirty FROM sessions WHERE id = $1`,
        [chat],
      );
      expect(row.rows[0]).toEqual({ name: "ex-name", name_dirty: true });
    } finally {
      await query(`DELETE FROM sessions WHERE id = $1`, [chat]);
    }
  });

  it("rejects renaming an unknown session", async () => {
    await expect(
      renameConversation(`ex-missing-${Date.now()}`, "ex-name"),
    ).rejects.toBeInstanceOf(SessionNotFoundError);
  });

  it("reads subagent metadata and filters runs by source and date", async () => {
    const parent = `ex-sub-parent-${Date.now()}`;
    const child = `ex-sub-child-${Date.now()}`;
    try {
      await query(
        `INSERT INTO sessions (id, status, project, created_at)
         VALUES ($1, 'pending', 'fuse-test-project', '2020-01-02T12:00:00Z')`,
        [parent],
      );
      const call = await query<{ id: string }>(
        `INSERT INTO events (session_id, seq, type)
         VALUES ($1, 0, 'tool_call') RETURNING id`,
        [parent],
      );
      await query(
        `INSERT INTO event_tool_call
           (event_id, event_type, call_id, name, arguments)
         VALUES ($1, 'tool_call', 'ex-sub-call', 'task', '{}')`,
        [call.rows[0].id],
      );
      await query(
        `INSERT INTO sessions
           (id, status, project, agent, source, parent_session_id,
            parent_tool_call_id, created_at)
         VALUES ($1, 'pending', 'fuse-test-project', 'red', 'subagent', $2, $3,
                 '2020-01-02T12:00:00Z')`,
        [child, parent, call.rows[0].id],
      );

      await expect(readMeta(child)).resolves.toMatchObject({
        source: "subagent",
        parentSessionId: parent,
      });
      await expect(readSubagents(parent)).resolves.toEqual([
        {
          id: child,
          agent: "red",
          status: "pending",
          callId: "ex-sub-call",
        },
      ]);

      const subagentRuns = await listRuns({ source: "subagent" }, 1000);
      expect(subagentRuns.some((run) => run.id === child)).toBe(true);
      expect(subagentRuns.some((run) => run.id === parent)).toBe(false);

      const manualRuns = await listRuns({ source: "manual" }, 1000);
      expect(manualRuns.some((run) => run.id === parent)).toBe(true);
      expect(manualRuns.some((run) => run.id === child)).toBe(false);

      const sameDay = await listRuns(
        { from: "2020-01-02", to: "2020-01-02" },
        1000,
      );
      expect(sameDay.some((run) => run.id === child)).toBe(true);
      const nextDay = await listRuns({ from: "2020-01-03" }, 1000);
      expect(nextDay.some((run) => run.id === child)).toBe(false);
    } finally {
      await query(`DELETE FROM sessions WHERE id IN ($1, $2)`, [parent, child]);
    }
  });

  it("rejects an invalid id", async () => {
    await expect(readMeta("../etc")).rejects.toThrow("invalid run id");
    await expect(
      createConversation("../etc", "ex", "scribe", "wc", "ex-model"),
    ).rejects.toThrow("invalid run id");
    await expect(
      appendUserMessage("../etc", "ex", "scribe", "wc", "ex-model"),
    ).rejects.toThrow("invalid run id");
    await expect(renameConversation("../etc", "ex")).rejects.toThrow(
      "invalid run id",
    );
  });
});
