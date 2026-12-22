import { ZodError } from "zod";

import { query, transaction } from "@/lib/db";
import { BadRequest, HttpError } from "@/lib/errors";
import {
  isPlanType,
  MAX_PLAN_DATA_BYTES,
  parsePlanData,
  serializedPlanSize,
  type PlanDetail,
  type PlanSummary,
  type PlanType,
} from "@/lib/plan-schema";
import { renderPlan } from "@/lib/plan-templates";
import { isValidRunId } from "@/lib/session";

interface PlanRow {
  id: string | number;
  session_id: string;
  type: string;
  name: string;
  title: string;
  description: string;
  revision: string | number;
  created_at: Date | string;
  updated_at: Date | string;
  inherited?: boolean;
  data?: unknown;
}

interface PlanLockRow {
  id: string | number;
  session_id: string;
  type: string;
  revision: string | number;
  owned: boolean;
  inherited: boolean;
}

const summaryColumns = `p.id, p.session_id, p.type, p.name, p.title, p.description,
  p.revision, p.created_at, p.updated_at, p.session_id <> $1 AS inherited`;

function toSafeNumber(value: string | number, label: string): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(number)) {
    throw new Error(`invalid plan ${label}: ${String(value)}`);
  }
  return number;
}

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function planType(value: string): PlanType {
  if (!isPlanType(value)) throw new Error(`invalid stored plan type: ${value}`);
  return value;
}

function toSummary(row: PlanRow): PlanSummary {
  return {
    id: toSafeNumber(row.id, "id"),
    sessionId: row.session_id,
    type: planType(row.type),
    name: row.name,
    title: row.title,
    description: row.description,
    revision: toSafeNumber(row.revision, "revision"),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    inherited: row.inherited ?? false,
  };
}

function toDetail(row: PlanRow): PlanDetail {
  const summary = toSummary(row);
  const data = parsePlanData(summary.type, row.data);
  return {
    ...summary,
    data,
    markdown: renderPlan(
      summary.type,
      data,
      summary.createdAt,
      summary.updatedAt,
    ),
  };
}

function requireSessionId(sessionId: string): void {
  if (!isValidRunId(sessionId))
    throw new Error(`invalid session id: ${sessionId}`);
}

function requirePlanId(planId: number): void {
  if (!Number.isSafeInteger(planId) || planId <= 0) {
    throw new BadRequest("invalid plan id");
  }
}

export class PlanNotFoundError extends HttpError {
  constructor(planId: number) {
    super(404, "plan_not_found", `plan not found: ${planId}`);
  }
}

export class PlanReadOnlyError extends HttpError {
  constructor(planId: number) {
    super(
      403,
      "plan_read_only",
      `plan ${planId} belongs to a parent session and is read-only`,
    );
  }
}

export class PlanConflictError extends HttpError {
  constructor(planId: number) {
    super(
      409,
      "plan_conflict",
      `plan ${planId} changed elsewhere; reload it and try again`,
    );
  }
}

export class PlanNameConflictError extends HttpError {
  constructor(name: string) {
    super(
      409,
      "plan_name_conflict",
      `a plan named ${name} already exists in this session`,
    );
  }
}

/** List a session's own plans and its direct parent's plans. */
export async function listSessionPlans(
  sessionId: string,
): Promise<PlanSummary[]> {
  requireSessionId(sessionId);
  const result = await query<PlanRow>(
    `SELECT ${summaryColumns}
       FROM plans p
      WHERE p.session_id = $1
         OR p.session_id = (SELECT s.parent_session_id FROM sessions s WHERE s.id = $1)
      ORDER BY (p.session_id = $1) DESC, p.updated_at DESC, p.id DESC`,
    [sessionId],
  );
  return result.rows.map(toSummary);
}

/** Read one visible plan with its parsed data and rendered Markdown. */
export async function readSessionPlan(
  sessionId: string,
  planId: number,
): Promise<PlanDetail> {
  requireSessionId(sessionId);
  requirePlanId(planId);
  const result = await query<PlanRow>(
    `SELECT ${summaryColumns}, p.data
       FROM plans p
      WHERE p.id = $2
        AND (p.session_id = $1
             OR p.session_id = (SELECT s.parent_session_id FROM sessions s WHERE s.id = $1))`,
    [sessionId, planId],
  );
  const row = result.rows[0];
  if (!row) throw new PlanNotFoundError(planId);
  return toDetail(row);
}

/**
 * Replace one own-session plan at the expected revision. The body data is
 * validated against the stored plan type before the revision increments.
 */
export async function updateSessionPlan(
  sessionId: string,
  planId: number,
  revision: number,
  input: unknown,
): Promise<PlanDetail> {
  requireSessionId(sessionId);
  requirePlanId(planId);
  if (!Number.isSafeInteger(revision) || revision <= 0) {
    throw new BadRequest("invalid plan revision");
  }

  return transaction(async (client) => {
    const locked = await client.query<PlanLockRow>(
      `SELECT p.id, p.session_id, p.type, p.revision,
              p.session_id = $2 AS owned,
              EXISTS (
                SELECT 1 FROM sessions s
                 WHERE s.id = $2 AND s.parent_session_id = p.session_id
              ) AS inherited
         FROM plans p
        WHERE p.id = $1
          FOR UPDATE`,
      [planId, sessionId],
    );
    const current = locked.rows[0];
    if (!current) throw new PlanNotFoundError(planId);
    if (!current.owned) {
      if (current.inherited) throw new PlanReadOnlyError(planId);
      throw new PlanNotFoundError(planId);
    }
    if (toSafeNumber(current.revision, "revision") !== revision) {
      throw new PlanConflictError(planId);
    }

    const type = planType(current.type);
    let parsed;
    try {
      parsed = parsePlanData(type, input);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequest(err.issues[0]?.message ?? "invalid plan data");
      }
      throw err;
    }
    if (serializedPlanSize(parsed) > MAX_PLAN_DATA_BYTES) {
      throw new BadRequest(
        `plan data must be at most ${MAX_PLAN_DATA_BYTES} bytes`,
      );
    }

    let updated;
    try {
      updated = await client.query<PlanRow>(
        `UPDATE plans
            SET name = $2,
                title = $3,
                description = $4,
                data = $5::jsonb,
                revision = revision + 1,
                updated_at = now()
          WHERE id = $1 AND revision = $6
         RETURNING id, session_id, type, name, title, description, revision,
                   created_at, updated_at, false AS inherited, data`,
        [
          planId,
          parsed.name,
          parsed.title,
          parsed.desc,
          JSON.stringify(parsed),
          revision,
        ],
      );
    } catch (err) {
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: unknown }).code === "23505"
      ) {
        throw new PlanNameConflictError(parsed.name);
      }
      throw err;
    }

    const row = updated.rows[0];
    if (!row) throw new PlanConflictError(planId);
    return toDetail(row);
  });
}
