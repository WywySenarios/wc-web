import type { APIRoute } from "astro";

import { json, readPlanUpdate } from "@/lib/http";
import { readSessionPlan, updateSessionPlan } from "@/lib/plans";
import { isValidRunId } from "@/lib/session";

export const prerender = false;

function parsePlanId(value: string | undefined): number | null {
  if (!value || !/^[1-9][0-9]*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? "";
  const planId = parsePlanId(params.planId);
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);
  if (planId === null) return json({ error: "invalid plan id" }, 400);
  return json(await readSessionPlan(id, planId));
};

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";
  const planId = parsePlanId(params.planId);
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);
  if (planId === null) return json({ error: "invalid plan id" }, 400);
  const { data, revision } = await readPlanUpdate(request);
  return json(await updateSessionPlan(id, planId, revision, data));
};
