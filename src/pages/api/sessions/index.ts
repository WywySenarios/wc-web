import type { APIRoute } from "astro";

import { parseRunFilters } from "@/lib/filters";
import { json, readMessage } from "@/lib/http";
import { createRun } from "@/lib/runs";
import { listRuns } from "@/lib/store";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const filters = parseRunFilters(url.searchParams);
  return json({ runs: await listRuns(filters) });
};

export const POST: APIRoute = async ({ request }) => {
  const { message, agent, project, model, reasoning_effort } =
    await readMessage(request);
  const result = await createRun(
    message,
    agent,
    project,
    model,
    reasoning_effort ?? "",
  );
  return json(result.body, result.status);
};
