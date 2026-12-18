import { describe, expect, it } from "vitest";

import { reconcileReasoningEffort } from "@/lib/model-selection";
import type { ModelInfo } from "@/lib/providers";

const models: ModelInfo[] = [
  {
    id: "openai/ex-model",
    name: "ex-model",
    provider: "openai",
    reasoningEfforts: ["high", "none", "low"],
  },
  {
    id: "other/no-effort",
    name: "no-effort",
    provider: "other",
    reasoningEfforts: [],
  },
  {
    id: "other/effort-only",
    name: "effort-only",
    provider: "other",
    reasoningEfforts: ["medium", "high"],
  },
];

describe("reconcileReasoningEffort", () => {
  it("keeps a currently selected effort when the model supports it", () => {
    expect(reconcileReasoningEffort(models, "openai/ex-model", "high")).toBe(
      "high",
    );
  });

  it("prefers none when the previous effort is not supported", () => {
    expect(reconcileReasoningEffort(models, "openai/ex-model", "minimal")).toBe(
      "none",
    );
    expect(reconcileReasoningEffort(models, "openai/ex-model", "")).toBe(
      "none",
    );
  });

  it("falls back to the first offered effort when none is unavailable", () => {
    expect(reconcileReasoningEffort(models, "other/effort-only", "low")).toBe(
      "medium",
    );
  });

  it("returns an empty effort for a model with no efforts or no model", () => {
    expect(reconcileReasoningEffort(models, "other/no-effort", "high")).toBe(
      "",
    );
    expect(reconcileReasoningEffort(models, "", "high")).toBe("");
  });
});
