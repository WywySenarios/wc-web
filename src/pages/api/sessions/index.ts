import type { APIRoute } from "astro";

import { parseRunFilters } from "@/lib/filters";
import { errorResponse, json, readMessage } from "@/lib/http";
import { createRun } from "@/lib/runs";
import { listRuns } from "@/lib/store";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  try {
    const filters = parseRunFilters(url.searchParams);
    return json({ runs: await listRuns(filters) });
  } catch (err) {
    return errorResponse(err);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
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
  } catch (err) {
    return errorResponse(err);
  }
};
