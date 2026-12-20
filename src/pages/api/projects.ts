import type { APIRoute } from "astro";

import { errorResponse, json } from "@/lib/http";
import { getAvailableProjects, refreshProjects } from "@/lib/projects";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const { value: projects, stale } = await getAvailableProjects();
    const response = json({ projects });
    if (stale) void refreshProjects();
    return response;
  } catch (err) {
    return errorResponse(err);
  }
};
