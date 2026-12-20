import { describe, expect, it } from "vitest";

import { filterModels } from "@/lib/model-search";
import type { ModelInfo } from "@/lib/providers";

const models: ModelInfo[] = [
  {
    id: "openai/gpt-4o",
    name: "gpt-4o",
    provider: "openai",
    reasoningEfforts: [],
  },
  {
    id: "anthropic/claude-sonnet-4",
    name: "claude-sonnet-4",
    provider: "anthropic",
    reasoningEfforts: [],
  },
  {
    id: "openai/o3-mini",
    name: "o3-mini",
    provider: "openai",
    reasoningEfforts: [],
  },
];

describe("filterModels", () => {
  it("returns the original list for an empty or whitespace query", () => {
    expect(filterModels(models, "")).toBe(models);
    expect(filterModels(models, "   ")).toBe(models);
  });

  it("matches exact and partial full LLM ids", () => {
    expect(filterModels(models, "openai/gpt-4o").map((m) => m.id)).toEqual([
      "openai/gpt-4o",
    ]);
    expect(filterModels(models, "anthropic/").map((m) => m.id)).toEqual([
      "anthropic/claude-sonnet-4",
    ]);
  });

  it("matches by display name", () => {
    expect(filterModels(models, "claude").map((m) => m.id)).toEqual([
      "anthropic/claude-sonnet-4",
    ]);
  });

  it("matches case-insensitively", () => {
    expect(filterModels(models, "OPENAI/O3").map((m) => m.id)).toEqual([
      "openai/o3-mini",
    ]);
  });

  it("matches fuzzy subsequences", () => {
    expect(filterModels(models, "opnai g4o").map((m) => m.id)).toEqual([
      "openai/gpt-4o",
    ]);
  });

  it("requires every token to match", () => {
    expect(filterModels(models, "openai claude")).toEqual([]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(filterModels(models, "zzzz")).toEqual([]);
  });

  it("ranks exact and prefix matches ahead of looser matches", () => {
    expect(filterModels(models, "o3").map((m) => m.id)).toEqual([
      "openai/o3-mini",
    ]);
    expect(filterModels(models, "gpt").map((m) => m.id)).toEqual([
      "openai/gpt-4o",
    ]);
  });
});
