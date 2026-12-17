import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closePool, query } from "@/lib/db";
import { BadRequest } from "@/lib/errors";
import {
  listSessionPlans,
  PlanConflictError,
  PlanNameConflictError,
  PlanNotFoundError,
  PlanReadOnlyError,
  readSessionPlan,
  updateSessionPlan,
} from "@/lib/plans";

const enabled = process.env.WC_TEST_DATABASE === "1";

const quickData = {
  name: "ex-parent-plan",
  title: "ex-parent-title",
  desc: "ex-parent-desc.",
  scope: "ex-scope",
  goal: "ex-goal.",
  steps: [
    { action: "ex-step-1", details: ["ex-detail"] },
    { action: "ex-step-2" },
  ],
  files: [{ path: "ex-file.go", change: "ex-change." }],
  verification: ["ex-verify"],
};

describe.skipIf(!enabled)("plans store", () => {
  const stamp = Date.now();
  const prefix = `ex-plan-${stamp}`;
  const parent = `${prefix}-parent`;
  const child = `${prefix}-child`;
  const other = `${prefix}-other`;
  let parentPlanId = 0;
  let childPlanId = 0;

  beforeAll(async () => {
    await query(
      `INSERT INTO sessions (id, status, project) VALUES ($1, 'pending', 'fuse-test-project')`,
      [parent],
    );
    const event = await query<{ id: string }>(
      `INSERT INTO events (session_id, seq, type)
       VALUES ($1, 0, 'tool_call') RETURNING id`,
      [parent],
    );
    await query(
      `INSERT INTO event_tool_call
         (event_id, event_type, call_id, name, arguments)
       VALUES ($1, 'tool_call', 'ex_plan_call', 'task', '{}')`,
      [event.rows[0].id],
    );
    await query(
      `INSERT INTO sessions
         (id, status, project, source, parent_session_id, parent_tool_call_id)
       VALUES ($1, 'pending', 'fuse-test-project', 'subagent', $2, $3)`,
      [child, parent, event.rows[0].id],
    );
    await query(
      `INSERT INTO sessions (id, status, project)
       VALUES ($1, 'pending', 'fuse-test-project')`,
      [other],
    );

    const parentPlan = await query<{ id: string }>(
      `INSERT INTO plans (session_id, type, name, title, description, data)
       VALUES ($1, 'quick', $2, $3, $4, $5::jsonb) RETURNING id`,
      [
        parent,
        quickData.name,
        quickData.title,
        quickData.desc,
        JSON.stringify(quickData),
      ],
    );
    parentPlanId = Number(parentPlan.rows[0].id);

    const childPlan = await query<{ id: string }>(
      `INSERT INTO plans (session_id, type, name, title, description, data)
       VALUES ($1, 'quick', 'ex-child-plan', 'ex-child-title', 'ex-child-desc.', $2::jsonb)
       RETURNING id`,
      [
        child,
        JSON.stringify({
          ...quickData,
          name: "ex-child-plan",
          title: "ex-child-title",
        }),
      ],
    );
    childPlanId = Number(childPlan.rows[0].id);
  });

  afterAll(async () => {
    await query(`DELETE FROM sessions WHERE id LIKE $1`, [`${prefix}%`]);
    await closePool();
  });

  it("lists own and inherited parent plans", async () => {
    const parentList = await listSessionPlans(parent);
    expect(parentList.map((plan) => plan.id)).toEqual([parentPlanId]);
    expect(parentList.every((plan) => !plan.inherited)).toBe(true);

    const childList = await listSessionPlans(child);
    expect(childList[0]).toMatchObject({
      id: childPlanId,
      inherited: false,
    });
    expect(childList[1]).toMatchObject({
      id: parentPlanId,
      inherited: true,
    });

    await expect(listSessionPlans(other)).resolves.toEqual([]);
  });

  it("reads rendered Markdown for own and parent plans", async () => {
    const own = await readSessionPlan(parent, parentPlanId);
    expect(own).toMatchObject({
      id: parentPlanId,
      type: "quick",
      inherited: false,
      revision: 1,
    });
    expect(own.markdown).toContain("# ex-parent-title");
    expect(own.markdown).toContain("## Steps");
    expect(own.data).toMatchObject({ title: "ex-parent-title" });

    const inherited = await readSessionPlan(child, parentPlanId);
    expect(inherited.inherited).toBe(true);
    expect(inherited.markdown).toBe(own.markdown);

    await expect(readSessionPlan(other, parentPlanId)).rejects.toBeInstanceOf(
      PlanNotFoundError,
    );
  });

  it("rejects edits to inherited and foreign plans", async () => {
    await expect(
      updateSessionPlan(child, parentPlanId, 1, quickData),
    ).rejects.toBeInstanceOf(PlanReadOnlyError);
    await expect(
      updateSessionPlan(other, parentPlanId, 1, quickData),
    ).rejects.toBeInstanceOf(PlanNotFoundError);
  });

  it("updates a plan at the current revision and increments revision", async () => {
    const edited = await updateSessionPlan(parent, parentPlanId, 1, {
      ...quickData,
      title: "ex-edited-title",
      goal: "ex-edited-goal.",
      steps: [{ action: "ex-edited-step" }],
    });
    expect(edited).toMatchObject({
      id: parentPlanId,
      title: "ex-edited-title",
      description: quickData.desc,
      revision: 2,
      inherited: false,
    });
    expect(edited.data).toMatchObject({
      title: "ex-edited-title",
      goal: "ex-edited-goal.",
      steps: [{ action: "ex-edited-step" }],
    });
    expect(edited.markdown).toContain("# ex-edited-title");
    expect(edited.markdown).toContain("1. ex-edited-step");
    expect(edited.markdown).not.toContain("ex-detail");

    await expect(
      updateSessionPlan(parent, parentPlanId, 1, quickData),
    ).rejects.toBeInstanceOf(PlanConflictError);
  });

  it("rejects invalid data and duplicate plan names", async () => {
    await expect(
      updateSessionPlan(parent, parentPlanId, 2, {
        ...quickData,
        title: "   ",
      }),
    ).rejects.toBeInstanceOf(BadRequest);

    await query(
      `INSERT INTO plans (session_id, type, name, title, description, data)
       VALUES ($1, 'quick', 'ex-second-plan', 'ex-second-title', 'ex-second-desc.', $2::jsonb)`,
      [
        parent,
        JSON.stringify({
          ...quickData,
          name: "ex-second-plan",
          title: "ex-second-title",
        }),
      ],
    );
    await expect(
      updateSessionPlan(parent, parentPlanId, 2, {
        ...quickData,
        name: "ex-second-plan",
      }),
    ).rejects.toBeInstanceOf(PlanNameConflictError);
  });
});
