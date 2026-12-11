import { ZodError } from "zod";

import { BadRequest, messageOf } from "@/lib/errors";
import { parseMessageBody } from "@/lib/message";

/** Serialize a JSON response that never caches. */
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

/**
 * Read a JSON `{ message }` body. Throws BadRequest when the body is not JSON
 * or fails validation.
 */
export async function readMessage(request: Request): Promise<string> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new BadRequest("request body must be valid JSON");
  }
  try {
    return parseMessageBody(body).message;
  } catch (err) {
    if (err instanceof ZodError) {
      throw new BadRequest(err.issues[0]?.message ?? "invalid request body");
    }
    throw err;
  }
}

/** Map a typed request error to its status; everything else is a server error. */
export function errorResponse(err: unknown): Response {
  const status = err instanceof BadRequest ? 400 : 500;
  return json({ error: messageOf(err) }, status);
}
