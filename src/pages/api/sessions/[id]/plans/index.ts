import type { APIRoute } from "astro";

import { errorResponse, json } from "@/lib/http";
import { listSessionPlans } from "@/lib/plans";
import { isValidRunId } from "@/lib/session";

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? "";
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);
  try {
    return json({ plans: await listSessionPlans(id) });
  } catch (err) {
    return errorResponse(err);
  }
};
