import { createJobFromCronJob } from "@/lib/kube";
import { newRunId } from "@/lib/session";
import { isActive, isTerminal } from "@/lib/status";
import { listRuns, readEvents, readMeta, type StoredEvent } from "@/lib/store";
import type { HarnessEvent, RunMeta, RunStatus } from "@/lib/types";

const STALE_AFTER_MS = 900_000;
const START_TIMEOUT_MS = 60_000;
const POLL_MS = 500;
const RUN_LIMIT = 100;

export interface CreateResult {
  status: number;
  body: { id?: string; error?: string };
}

export interface StreamHandlers {
  send: (event: HarnessEvent) => void;
  close: () => void;
  signal?: AbortSignal;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The newest non-stale active run, if any. */
export async function activeRun(): Promise<RunMeta | null> {
  const runs = await listRuns(RUN_LIMIT);
  const now = Date.now();
  return (
    runs.find(
      (run) =>
        isActive(run.status) &&
        now - Date.parse(run.createdAt) < STALE_AFTER_MS,
    ) ?? null
  );
}

export async function createRun(): Promise<CreateResult> {
  const active = await activeRun();
  if (active) {
    return {
      status: 409,
      body: { error: "a run is already active; wait for it to finish" },
    };
  }

  const id = newRunId();
  try {
    await createJobFromCronJob(id, id);
  } catch (err) {
    return { status: 502, body: { error: messageOf(err) } };
  }
  return { status: 202, body: { id } };
}

/**
 * Replay persisted events, then poll Postgres until the session is terminal.
 * Waits up to START_TIMEOUT_MS for a row the harness has not inserted yet.
 */
export async function streamRun(
  id: string,
  handlers: StreamHandlers,
): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  let meta = await readMeta(id);
  while (!meta && Date.now() < deadline && !handlers.signal?.aborted) {
    await sleep(POLL_MS);
    meta = await readMeta(id);
  }
  if (!meta) {
    handlers.send({ type: "error", message: "run not found" });
    handlers.close();
    return;
  }

  let lastSeq = -1;
  let sawEnd = false;
  const send = (event: StoredEvent): void => {
    lastSeq = Math.max(lastSeq, event.seq);
    if (event.type === "session_end") sawEnd = true;
    handlers.send(event);
  };

  for (const event of await readEvents(id, lastSeq)) send(event);

  if (isTerminal(meta.status)) {
    finish(meta.status, sawEnd, handlers);
    return;
  }

  while (!handlers.signal?.aborted) {
    await sleep(POLL_MS);
    for (const event of await readEvents(id, lastSeq)) send(event);

    const current = await readMeta(id);
    if (current && isTerminal(current.status)) {
      for (const event of await readEvents(id, lastSeq)) send(event);
      finish(current.status, sawEnd, handlers);
      return;
    }
  }
  handlers.close();
}

function finish(
  status: RunStatus,
  sawEnd: boolean,
  handlers: StreamHandlers,
): void {
  if (!sawEnd) {
    handlers.send({ type: "session_end", ok: status === "completed" });
  }
  handlers.close();
}
