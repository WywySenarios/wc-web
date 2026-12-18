import type { APIRoute } from "astro";

import { errorResponse, json, readMessage } from "@/lib/http";
import { appendRunMessage } from "@/lib/runs";
import { isValidRunId } from "@/lib/session";
import { SessionBusyError, SessionNotFoundError } from "@/lib/store";

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);

  try {
    const { message, agent, project, model, reasoning_effort } =
      await readMessage(request);
    await appendRunMessage(
      id,
      message,
      agent,
      project,
      model,
      reasoning_effort ?? "",
    );
    return json({ status: "pending" }, 202);
  } catch (err) {
    if (err instanceof SessionBusyError) {
      return json({ error: "a turn is already in flight" }, 409);
    }
    if (err instanceof SessionNotFoundError) {
      return json({ error: err.message }, 404);
    }
    return errorResponse(err);
  }
};
