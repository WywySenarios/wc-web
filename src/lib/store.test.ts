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
    await query(`INSERT INTO sessions (id, status) VALUES ($1, 'running')`, [
      id,
    ]);
    await query(
      `INSERT INTO events (session_id, seq, type, payload) VALUES ($1, $2, $3, $4)`,
      [
        id,
        0,
        "assistant_delta",
        JSON.stringify({ type: "assistant_delta", text: "ex-he" }),
      ],
    );
    await query(
      `INSERT INTO events (session_id, seq, type, payload) VALUES ($1, $2, $3, $4)`,
      [
        id,
        1,
        "assistant_delta",
        JSON.stringify({ type: "assistant_delta", text: "ex-llo" }),
      ],
    );
  });

  afterAll(async () => {
    await query(`DELETE FROM sessions WHERE id = $1`, [id]);
    await closePool();
  });

  it("reads the session", async () => {
    await expect(readMeta(id)).resolves.toMatchObject({
      id,
      status: "running",
    });
    await expect(readStatus(id)).resolves.toBe("running");
  });

  it("lists the session", async () => {
    const runs = await listRuns();
    expect(runs.some((run) => run.id === id)).toBe(true);
  });

  it("reads events in order", async () => {
    const events = await readEvents(id);
    expect(events.map((event) => event.seq)).toEqual([0, 1]);
    expect(events[0]).toMatchObject({
      type: "assistant_delta",
      text: "ex-he",
    });
  });

  it("reads events after a sequence", async () => {
    const events = await readEvents(id, 0);
    expect(events.map((event) => event.seq)).toEqual([1]);
  });

  it("creates and finishes a session", async () => {
    const created = `ex-created-${Date.now()}`;
    try {
      await createSession(created);
      await expect(readStatus(created)).resolves.toBe("pending");
      await finishSession(created, "failed");
      const meta = await readMeta(created);
      expect(meta).toMatchObject({ id: created, status: "failed" });
      expect(meta?.finishedAt).toBeTruthy();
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
