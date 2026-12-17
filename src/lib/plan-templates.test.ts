import { describe, expect, it } from "vitest";

import {
  parsePlanData,
  planUpdateBodySchema,
  type PlanType,
} from "@/lib/plan-schema";
import { renderPlan } from "@/lib/plan-templates";

const fixtures: Record<string, { type: PlanType; data: unknown }> = {
  quick: {
    type: "quick",
    data: {
      name: "ex-quick-plan",
      title: "ex-quick-title",
      desc: "ex-quick-desc.",
      scope: "ex-quick-scope",
      goal: "ex-quick-goal.",
      steps: [
        {
          action: "ex-quick-action-1",
          details: ["ex-quick-detail-1", "ex-quick-detail-2"],
        },
        { action: "ex-quick-action-2" },
      ],
      files: [{ path: "ex-quick-file.go", change: "ex-quick-change." }],
      verification: ["ex-quick-verify"],
    },
  },
  tdd: {
    type: "tdd",
    data: {
      name: "ex-tdd-plan",
      title: "ex-tdd-title",
      desc: "ex-tdd-desc.",
      cycle_budget: 2,
      prerequisites: ["ex-tdd-prerequisite"],
      overview: "ex-tdd-overview.",
      non_goals: ["ex-tdd-non-goal"],
      cycles: [
        {
          title: "ex-tdd-cycle",
          mode: "ephemeral",
          description: "ex-tdd-cycle-desc.",
          properties: [
            {
              description: "ex-tdd-property-1",
              tests: [
                {
                  file: "ex-tdd_test.go",
                  assertion: "ex-tdd-assertion-1",
                },
              ],
            },
            {
              description: "ex-tdd-property-2",
              tests: [
                {
                  file: "ex-tdd_test.go",
                  assertion: "ex-tdd-assertion-2",
                },
              ],
            },
          ],
        },
      ],
      risks: ["ex-tdd-risk"],
      architecture: "ex-tdd-architecture.",
    },
  },
  single: {
    type: "migration",
    data: {
      name: "ex-single-plan",
      title: "ex-single-title",
      desc: "ex-single-desc.",
      scope: "single-repo",
      phase_budget: 3,
      artifact_budget: 0,
      prerequisites: [],
      rollback: "automatic",
      current_state: "ex-single-current.",
      target_state: "ex-single-target.",
      non_goals: [],
      steps: [
        {
          action: "ex-single-step",
          locations: ["ex-single-a.go", "ex-single-b.go"],
          pattern: "ex-single-before -> ex-single-after",
        },
      ],
      validation: ["ex-single-validation"],
      rollback_plan: "ex-single-rollback.",
    },
  },
  cross: {
    type: "migration",
    data: {
      name: "ex-cross-plan",
      title: "ex-cross-title",
      desc: "ex-cross-desc.",
      scope: "cross-repo",
      phase_budget: 2,
      artifact_budget: 1,
      prerequisites: ["ex-cross-prerequisite"],
      rollback: "manual",
      current_state: "ex-cross-current.",
      target_state: "ex-cross-target.",
      non_goals: ["ex-cross-non-goal"],
      strategy: "ex-cross-strategy.",
      timeline: [
        {
          phase: "ex-cross-phase-1",
          duration: "ex-cross-duration",
          deadline: "ex-cross-deadline",
          dependencies: "ex-cross-dependency",
        },
      ],
      phases: [
        {
          title: "ex-cross-phase",
          mode: "ephemeral",
          description: "ex-cross-phase-desc.",
          actions: [
            {
              action: "ex-cross-action",
              locations: ["ex-cross-path"],
              pattern: "ex-cross-before -> ex-cross-after",
            },
          ],
          validation: ["ex-cross-phase-validation"],
          rollback: ["ex-cross-phase-rollback"],
        },
      ],
      cleanup: {
        remove: ["ex-cross-remove"],
        verify: ["ex-cross-verify"],
      },
      validation_signoff: ["ex-cross-signoff"],
      risks: [
        {
          risk: "ex-cross-risk",
          likelihood: "M",
          impact: "H",
          mitigation: "ex-cross-mitigation",
        },
      ],
      rollback_plan: "ex-cross-rollback.",
      appendix: "ex-cross-appendix",
    },
  },
};

const created = "2026-12-16T16:00:00.000Z";
const updated = "2026-12-16T17:00:00.000Z";

describe("plan schema", () => {
  it.each(Object.entries(fixtures))(
    "accepts valid %s data",
    (_name, fixture) => {
      expect(() => parsePlanData(fixture.type, fixture.data)).not.toThrow();
    },
  );

  it("allows empty arrays", () => {
    const data = fixtures.single.data as Record<string, unknown>;
    expect(() =>
      parsePlanData("migration", {
        ...data,
        prerequisites: [],
        non_goals: [],
      }),
    ).not.toThrow();
  });

  it.each([
    [
      "unknown top-level field",
      { ...(fixtures.quick.data as object), extra: true },
    ],
    [
      "unknown nested field",
      {
        ...(fixtures.quick.data as object),
        steps: [{ action: "ex-quick-action-2", extra: true }],
      },
    ],
    ["wrong string type", { ...(fixtures.quick.data as object), title: 42 }],
    ["blank title", { ...(fixtures.quick.data as object), title: "   " }],
    ["bad slug", { ...(fixtures.quick.data as object), name: "ex-Bad" }],
    [
      "long title",
      { ...(fixtures.quick.data as object), title: `ex-${"a".repeat(98)}` },
    ],
    ["wrong int type", { ...(fixtures.tdd.data as object), cycle_budget: "2" }],
    ["fractional int", { ...(fixtures.tdd.data as object), cycle_budget: 2.5 }],
    ["zero budget", { ...(fixtures.tdd.data as object), cycle_budget: 0 }],
    [
      "negative artifacts",
      { ...(fixtures.single.data as object), artifact_budget: -1 },
    ],
    [
      "invalid mode",
      {
        ...(fixtures.tdd.data as object),
        cycles: [
          {
            ...(fixtures.tdd.data as { cycles: object[] }).cycles[0],
            mode: "ex-forever",
          },
        ],
      },
    ],
    [
      "invalid scope",
      { ...(fixtures.single.data as object), scope: "ex-local" },
    ],
    [
      "single-repo with cross field",
      {
        ...(fixtures.single.data as object),
        strategy: "ex-cross",
      },
    ],
    [
      "cross-repo missing strategy",
      (() => {
        const { strategy: _strategy, ...rest } = fixtures.cross.data as Record<
          string,
          unknown
        >;
        return rest;
      })(),
    ],
    [
      "missing array",
      { ...(fixtures.quick.data as object), verification: null },
    ],
  ])("rejects %s", (_name, data) => {
    const type =
      "cycle_budget" in data || "cycles" in data
        ? "tdd"
        : "scope" in data
          ? "migration"
          : "quick";
    expect(() => parsePlanData(type as PlanType, data)).toThrow();
  });
});

describe("plan update body", () => {
  it("accepts data and revision", () => {
    expect(
      planUpdateBodySchema.parse({ data: { name: "ex-name" }, revision: 1 }),
    ).toEqual({ data: { name: "ex-name" }, revision: 1 });
  });

  it.each([
    [{ revision: 1 }],
    [{ data: {} }],
    [{ data: [], revision: 1 }],
    [{ data: {}, revision: 0 }],
    [{ data: {}, revision: 1, extra: true }],
  ])("rejects invalid body %#v", (body) => {
    expect(() => planUpdateBodySchema.parse(body)).toThrow();
  });
});

describe("plan templates", () => {
  const md = (text: string) => text.replaceAll("§", "`");
  const render = (name: string) => {
    const fixture = fixtures[name];
    const data = parsePlanData(fixture.type, fixture.data);
    return renderPlan(fixture.type, data, created, updated);
  };

  it("renders quick plans", () => {
    expect(render("quick")).toBe(
      md(`---
name: ex-quick-plan
type: quick
scope: ex-quick-scope
desc: ex-quick-desc.
created: 2026-12-16T16:00:00Z
last_updated: 2026-12-16T17:00:00Z
---

# ex-quick-title

> Ephemeral: delete this file when the task completes. The durable record is the code and the edit report.

## Goal

ex-quick-goal.

## Steps

1. ex-quick-action-1
   - ex-quick-detail-1
   - ex-quick-detail-2

2. ex-quick-action-2

## Files affected

- §ex-quick-file.go§ — ex-quick-change.

## Verification

- ex-quick-verify
`),
    );
  });

  it("renders tdd plans", () => {
    expect(render("tdd")).toBe(
      md(`---
name: ex-tdd-plan
desc: ex-tdd-desc.
cycle_count: 1
cycle_budget: 2
prerequisites:
  - ex-tdd-prerequisite
created: 2026-12-16T16:00:00Z
last_updated: 2026-12-16T17:00:00Z
---

# ex-tdd-title

## Overview

ex-tdd-overview.

## Non-Goals

- ex-tdd-non-goal

## Cycles

### ex-tdd-cycle [ephemeral]

ex-tdd-cycle-desc.

1. ex-tdd-property-1
   - §ex-tdd_test.go§: ex-tdd-assertion-1
2. ex-tdd-property-2
   - §ex-tdd_test.go§: ex-tdd-assertion-2

## Risks & Concessions

- ex-tdd-risk

## Architecture

ex-tdd-architecture.
`),
    );
  });

  it("renders single-repo strategist plans", () => {
    expect(render("single")).toBe(
      md(`---
name: ex-single-plan
type: migration
scope: single-repo
desc: ex-single-desc.
phases: 1
phase_budget: 3
artifact_budget: 0
prerequisites: []
rollback: automatic
created: 2026-12-16T16:00:00Z
last_updated: 2026-12-16T17:00:00Z
---

# ex-single-title

## Current State

ex-single-current.

## Target State

ex-single-target.

## Non-Goals

None.

## Steps

1. ex-single-step
   - **Locations:** ex-single-a.go, ex-single-b.go
   - **Pattern:** ex-single-before -> ex-single-after

## Validation

- ex-single-validation

## Rollback

ex-single-rollback.
`),
    );
  });

  it("renders cross-repo strategist plans", () => {
    expect(render("cross")).toBe(
      md(`---
name: ex-cross-plan
type: migration
scope: cross-repo
desc: ex-cross-desc.
phases: 1
phase_budget: 2
artifact_budget: 1
prerequisites:
  - ex-cross-prerequisite
rollback: manual
created: 2026-12-16T16:00:00Z
last_updated: 2026-12-16T17:00:00Z
---

# ex-cross-title

## Current State

ex-cross-current.

## Target State

ex-cross-target.

## Non-Goals

- ex-cross-non-goal

## Strategy

ex-cross-strategy.

## Timeline

| Phase | Estimated duration | Deadline | Dependencies |
| ----- | ------------------ | -------- | ------------ |
| ex-cross-phase-1 | ex-cross-duration | ex-cross-deadline | ex-cross-dependency |

## Phases

### Phase 1: ex-cross-phase [ephemeral]

ex-cross-phase-desc.

**Actions:**

1. ex-cross-action
   - **Locations:** ex-cross-path
   - **Pattern:** ex-cross-before -> ex-cross-after

**Validation:**

- ex-cross-phase-validation

**Rollback:**

- ex-cross-phase-rollback

## End-State Artifact Cleanup

**Remove:**

- [ ] ex-cross-remove

**Verify:**

- [ ] ex-cross-verify

## Validation & Sign-off

- ex-cross-signoff

## Risks & Mitigations

| # | Risk | Likelihood | Impact | Mitigation |
| - | ---- | ---------- | ------ | ---------- |
| 1 | ex-cross-risk | M | H | ex-cross-mitigation |

## Rollback Plan

ex-cross-rollback.

## Appendix

ex-cross-appendix
`),
    );
  });
});
