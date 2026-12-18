import { ZodError } from "zod";

import { BadRequest, messageOf } from "@/lib/errors";
import { parseMessageBody, type MessageBody } from "@/lib/message";
import { parseRenameBody, type RenameBody } from "@/lib/name";
import { parsePlanUpdateBody, type PlanUpdateBody } from "@/lib/plan-schema";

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

async function readJSON(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new BadRequest("request body must be valid JSON");
  }
}

/** Turn a ZodError into a BadRequest; rethrow anything else untouched. */
function rethrowBadRequest(err: unknown): never {
  if (err instanceof ZodError) {
    throw new BadRequest(err.issues[0]?.message ?? "invalid request body");
  }
  throw err;
}

/**
 * Read a JSON `{ message, agent, project, model, reasoning_effort? }` body.
 * Throws BadRequest when the body is not JSON or fails validation.
 */
export async function readMessage(request: Request): Promise<MessageBody> {
  try {
    return parseMessageBody(await readJSON(request));
  } catch (err) {
    return rethrowBadRequest(err);
  }
}

/**
 * Read a JSON `{ name }` body. Throws BadRequest when the body is not JSON or
 * fails validation.
 */
export async function readRename(request: Request): Promise<RenameBody> {
  try {
    return parseRenameBody(await readJSON(request));
  } catch (err) {
    return rethrowBadRequest(err);
  }
}

/**
 * Read a JSON `{ data, revision }` plan update body. Throws BadRequest when
 * the body is not JSON or fails validation.
 */
export async function readPlanUpdate(
  request: Request,
): Promise<PlanUpdateBody> {
  try {
    return parsePlanUpdateBody(await readJSON(request));
  } catch (err) {
    return rethrowBadRequest(err);
  }
}

/** Map a typed request error to its status; everything else is a server error. */
export function errorResponse(err: unknown): Response {
  const status = err instanceof BadRequest ? 400 : 500;
  return json({ error: messageOf(err) }, status);
}
