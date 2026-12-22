import type { APIRoute } from "astro";

import { json } from "@/lib/http";
import { listMCPStatuses, readSessionMCP } from "@/lib/mcp";
import { isValidRunId } from "@/lib/session";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const session = url.searchParams.get("session");
  if (session !== null && !isValidRunId(session)) {
    return json({ error: "invalid run id" }, 400);
  }
  const servers = session
    ? await readSessionMCP(session)
    : await listMCPStatuses();
  return json({ servers });
};
