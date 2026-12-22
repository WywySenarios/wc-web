import type { APIRoute } from "astro";

import { json, readMessage } from "@/lib/http";
import { appendRunMessage } from "@/lib/runs";
import { isValidRunId } from "@/lib/session";

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);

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
};
