import type { APIRoute } from "astro";

import { errorResponse, json, readMessage } from "@/lib/http";
import { createRun } from "@/lib/runs";
import { listRuns } from "@/lib/store";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    return json({ runs: await listRuns() });
  } catch (err) {
    return errorResponse(err);
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const { message, agent, project } = await readMessage(request);
    const result = await createRun(message, agent, project);
    return json(result.body, result.status);
  } catch (err) {
    return errorResponse(err);
  }
};
