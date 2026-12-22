import type { APIRoute } from "astro";

import { json } from "@/lib/http";
import { getAvailableProjects, refreshProjects } from "@/lib/projects";

export const prerender = false;

export const GET: APIRoute = async () => {
  const { value: projects, stale } = await getAvailableProjects();
  const response = json({ projects });
  if (stale) void refreshProjects();
  return response;
};
