import type { APIRoute } from "astro";

import { errorResponse, json } from "@/lib/http";
import { listProjects } from "@/lib/projects";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    return json({ projects: await listProjects() });
  } catch (err) {
    return errorResponse(err);
  }
};
