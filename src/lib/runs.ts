import { newRunId } from "@/lib/session";
import {
  createConversation,
  readEvents,
  readMeta,
  type StoredEvent,
} from "@/lib/store";
import type { HarnessEvent } from "@/lib/types";

const START_TIMEOUT_MS = 60_000;
const POLL_MS = 500;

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

export async function createRun(message: string): Promise<CreateResult> {
  const id = newRunId();
  await createConversation(id, message);
  return { status: 202, body: { id } };
}

/**
 * Replay persisted events, then keep polling Postgres so the same connection
 * carries every turn of the chat until the client aborts. Waits up to
 * START_TIMEOUT_MS for a row the harness has not inserted yet.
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
  const send = (event: StoredEvent): void => {
    lastSeq = Math.max(lastSeq, event.seq);
    handlers.send(event);
  };

  for (const event of await readEvents(id, lastSeq)) send(event);

  while (!handlers.signal?.aborted) {
    await sleep(POLL_MS);
    for (const event of await readEvents(id, lastSeq)) send(event);
  }
  handlers.close();
}
