import type { APIRoute } from "astro";

import { errorResponse, json } from "@/lib/http";
import { isValidRunId } from "@/lib/session";
import { readSubagents } from "@/lib/store";

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? "";
  if (!isValidRunId(id)) {
    return json({ error: "invalid run id" }, 400);
  }
  try {
    return json({ subagents: await readSubagents(id) });
  } catch (err) {
    return errorResponse(err);
  }
};
