import { z } from "zod";

export const PLAN_TYPES = [
  "quick",
  "tdd",
  "migration",
  "policy",
  "config",
] as const;

export type PlanType = (typeof PLAN_TYPES)[number];

export const MAX_PLAN_DATA_BYTES = 64 * 1024;

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isPlanType(value: unknown): value is PlanType {
  return (
    typeof value === "string" &&
    (PLAN_TYPES as readonly string[]).includes(value)
  );
}

const nonBlank = () =>
  z.string().refine((value) => value.trim() !== "", "must not be blank");

const slugSchema = z
  .string()
  .trim()
  .regex(SLUG_RE, "name must be a lowercase slug");

const titleSchema = z
  .string()
  .trim()
  .min(1, "title is required")
  .max(100, "title must be at most 100 characters");

const commonFields = {
  name: slugSchema,
  title: titleSchema,
  desc: nonBlank(),
};

const quickStepSchema = z.strictObject({
  action: nonBlank(),
  details: z.array(nonBlank()).optional(),
});

const quickFileSchema = z.strictObject({
  path: nonBlank(),
  change: nonBlank(),
});

export const quickPlanSchema = z.strictObject({
  ...commonFields,
  scope: nonBlank(),
  goal: nonBlank(),
  steps: z.array(quickStepSchema),
  files: z.array(quickFileSchema),
  verification: z.array(nonBlank()),
});

const tddTestSchema = z.strictObject({
  file: nonBlank(),
  assertion: nonBlank(),
});

const tddPropertySchema = z.strictObject({
  description: nonBlank(),
  tests: z.array(tddTestSchema),
});

const tddCycleSchema = z.strictObject({
  title: nonBlank(),
  mode: z.enum(["ephemeral", "durable"]),
  description: nonBlank(),
  properties: z.array(tddPropertySchema),
});

export const tddPlanSchema = z.strictObject({
  ...commonFields,
  cycle_budget: z.number().int().positive(),
  prerequisites: z.array(nonBlank()),
  overview: nonBlank(),
  non_goals: z.array(nonBlank()),
  cycles: z.array(tddCycleSchema),
  risks: z.array(nonBlank()),
  architecture: nonBlank(),
});

const strategistBaseFields = {
  ...commonFields,
  phase_budget: z.number().int().positive(),
  artifact_budget: z.number().int().nonnegative(),
  prerequisites: z.array(nonBlank()),
  rollback: z.enum(["automatic", "manual", "none"]),
  current_state: nonBlank(),
  target_state: nonBlank(),
  non_goals: z.array(nonBlank()),
};

export const strategistSinglePlanSchema = z.strictObject({
  ...strategistBaseFields,
  scope: z.literal("single-repo"),
  steps: z.array(
    z.strictObject({
      action: nonBlank(),
      locations: z.array(nonBlank()),
      pattern: z.string().optional(),
    }),
  ),
  validation: z.array(nonBlank()),
  rollback_plan: nonBlank(),
});

export const strategistCrossPlanSchema = z.strictObject({
  ...strategistBaseFields,
  scope: z.literal("cross-repo"),
  strategy: nonBlank(),
  timeline: z.array(
    z.strictObject({
      phase: nonBlank(),
      duration: nonBlank(),
      deadline: z.string().optional(),
      dependencies: z.string().optional(),
    }),
  ),
  phases: z.array(
    z.strictObject({
      title: nonBlank(),
      mode: z.enum(["ephemeral", "durable"]),
      description: nonBlank(),
      actions: z.array(
        z.strictObject({
          action: nonBlank(),
          locations: z.array(nonBlank()),
          pattern: nonBlank(),
        }),
      ),
      validation: z.array(nonBlank()),
      rollback: z.array(nonBlank()),
    }),
  ),
  cleanup: z.strictObject({
    remove: z.array(nonBlank()),
    verify: z.array(nonBlank()),
  }),
  validation_signoff: z.array(nonBlank()),
  risks: z.array(
    z.strictObject({
      risk: nonBlank(),
      likelihood: nonBlank(),
      impact: nonBlank(),
      mitigation: nonBlank(),
    }),
  ),
  rollback_plan: nonBlank(),
  appendix: nonBlank(),
});

export const strategistPlanSchema = z.discriminatedUnion("scope", [
  strategistSinglePlanSchema,
  strategistCrossPlanSchema,
]);

export type QuickPlanData = z.infer<typeof quickPlanSchema>;
export type TddPlanData = z.infer<typeof tddPlanSchema>;
export type StrategistSinglePlanData = z.infer<
  typeof strategistSinglePlanSchema
>;
export type StrategistCrossPlanData = z.infer<typeof strategistCrossPlanSchema>;
export type StrategistPlanData =
  StrategistSinglePlanData | StrategistCrossPlanData;
export type PlanData = QuickPlanData | TddPlanData | StrategistPlanData;

/** Parse plan data for one plan type. Throws ZodError on invalid data. */
export function parsePlanData(type: PlanType, input: unknown): PlanData {
  switch (type) {
    case "quick":
      return quickPlanSchema.parse(input);
    case "tdd":
      return tddPlanSchema.parse(input);
    case "migration":
    case "policy":
    case "config":
      return strategistPlanSchema.parse(input);
  }
}

export const planUpdateBodySchema = z.strictObject({
  data: z.record(z.string(), z.unknown()),
  revision: z.number().int().positive(),
});

export type PlanUpdateBody = z.infer<typeof planUpdateBodySchema>;

export function parsePlanUpdateBody(input: unknown): PlanUpdateBody {
  return planUpdateBodySchema.parse(input);
}

export function serializedPlanSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export interface PlanSummary {
  id: number;
  sessionId: string;
  type: PlanType;
  name: string;
  title: string;
  description: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  inherited: boolean;
}

export interface PlanDetail extends PlanSummary {
  data: PlanData;
  markdown: string;
}
