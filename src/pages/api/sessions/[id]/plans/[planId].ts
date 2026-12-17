import type { APIRoute } from "astro";

import { errorResponse, json, readPlanUpdate } from "@/lib/http";
import {
  PlanConflictError,
  PlanNameConflictError,
  PlanNotFoundError,
  PlanReadOnlyError,
  readSessionPlan,
  updateSessionPlan,
} from "@/lib/plans";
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
  try {
    return json(await readSessionPlan(id, planId));
  } catch (err) {
    if (err instanceof PlanNotFoundError) {
      return json({ error: err.message }, 404);
    }
    return errorResponse(err);
  }
};

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";
  const planId = parsePlanId(params.planId);
  if (!isValidRunId(id)) return json({ error: "invalid run id" }, 400);
  if (planId === null) return json({ error: "invalid plan id" }, 400);
  try {
    const { data, revision } = await readPlanUpdate(request);
    return json(await updateSessionPlan(id, planId, revision, data));
  } catch (err) {
    if (err instanceof PlanNotFoundError) {
      return json({ error: err.message }, 404);
    }
    if (err instanceof PlanReadOnlyError) {
      return json({ error: err.message }, 403);
    }
    if (
      err instanceof PlanConflictError ||
      err instanceof PlanNameConflictError
    ) {
      return json({ error: err.message }, 409);
    }
    return errorResponse(err);
  }
};
