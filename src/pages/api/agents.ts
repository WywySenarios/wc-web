import type { APIRoute } from "astro";

import { listAgents } from "@/lib/agents";
import { errorResponse, json } from "@/lib/http";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    return json({ agents: await listAgents() });
  } catch (err) {
    return errorResponse(err);
  }
};
