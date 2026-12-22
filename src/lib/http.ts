import { ZodError } from "zod";

import { BadRequest, HttpError } from "@/lib/errors";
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
  const text = await request.text();
  try {
    return JSON.parse(text);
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

/**
 * Map typed HTTP errors to their status/code.
 * Unknown errors become a generic 500 after being logged server-side.
 */
export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    return json({ error: err.message, code: err.code }, err.status);
  }
  console.error("unhandled request error", err);
  return json({ error: "internal server error", code: "internal_error" }, 500);
}
