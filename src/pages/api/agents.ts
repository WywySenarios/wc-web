import type { APIRoute } from "astro";

import { getAvailableAgents, refreshAgents } from "@/lib/agents";
import { errorResponse, json } from "@/lib/http";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const { value: agents, stale } = await getAvailableAgents();
    const response = json({ agents });
    if (stale) void refreshAgents();
    return response;
  } catch (err) {
    return errorResponse(err);
  }
};
