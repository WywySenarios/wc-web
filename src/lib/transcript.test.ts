import { describe, expect, it } from "vitest";

import { buildEntries } from "@/lib/transcript";
import type { HarnessEvent } from "@/lib/types";

describe("buildEntries", () => {
  it("accumulates assistant deltas", () => {
    const events: HarnessEvent[] = [
      { type: "assistant_delta", text: "ex-he" },
      { type: "assistant_delta", text: "ex-llo" },
    ];
    expect(buildEntries(events)).toEqual([
      { kind: "message", id: "m0", text: "ex-heex-llo", streaming: true },
    ]);
  });

  it("finalizes on assistant_message", () => {
    const events: HarnessEvent[] = [
      { type: "assistant_delta", text: "ex-he" },
      { type: "assistant_message", text: "ex-final" },
    ];
    expect(buildEntries(events)).toEqual([
      { kind: "message", id: "m0", text: "ex-final", streaming: false },
    ]);
  });

  it("attaches tool results to their call", () => {
    const events: HarnessEvent[] = [
      {
        type: "tool_call",
        id: "ex_tool_call",
        name: "ex-tool",
        args: '{"cmd":"ex-args"}',
      },
      {
        type: "tool_result",
        id: "ex_tool_call",
        name: "ex-tool",
        exit: 0,
        output: "ex-output",
      },
    ];
    expect(buildEntries(events)).toEqual([
      {
        kind: "tool",
        id: "ex_tool_call",
        name: "ex-tool",
        args: '{"cmd":"ex-args"}',
        output: "ex-output",
        exit: 0,
      },
    ]);
  });

  it("skips blank raw lines", () => {
    expect(buildEntries([{ type: "raw", text: "   " }])).toEqual([]);
  });

  it("keeps errors", () => {
    expect(buildEntries([{ type: "error", message: "ex-error" }])).toEqual([
      { kind: "error", id: "e0", text: "ex-error" },
    ]);
  });

  it("render a user message", () => {
    expect(
      buildEntries([{ type: "user_message", text: "ex-question" }]),
    ).toEqual([{ kind: "user", id: "u0", text: "ex-question" }]);
  });

  it("folds usage events with running totals", () => {
    const events: HarnessEvent[] = [
      { type: "assistant_delta", text: "ex-answer" },
      { type: "assistant_message", text: "ex-answer" },
      {
        type: "usage",
        model: "ex-model",
        prompt_tokens: 12,
        completion_tokens: 5,
      },
      {
        type: "usage",
        model: "ex-model",
        prompt_tokens: 20,
        completion_tokens: 7,
      },
    ];
    expect(buildEntries(events)).toEqual([
      { kind: "message", id: "m0", text: "ex-answer", streaming: false },
      {
        kind: "usage",
        id: "c1",
        model: "ex-model",
        promptTokens: 12,
        completionTokens: 5,
        totalPromptTokens: 12,
        totalCompletionTokens: 5,
      },
      {
        kind: "usage",
        id: "c2",
        model: "ex-model",
        promptTokens: 20,
        completionTokens: 7,
        totalPromptTokens: 32,
        totalCompletionTokens: 12,
      },
    ]);
  });

  it("keeps the streamed message open across a usage event", () => {
    const events: HarnessEvent[] = [
      { type: "assistant_delta", text: "ex-he" },
      { type: "usage", prompt_tokens: 3, completion_tokens: 1 },
      { type: "assistant_message", text: "ex-hello" },
    ];
    expect(buildEntries(events)).toEqual([
      { kind: "message", id: "m0", text: "ex-hello", streaming: false },
      {
        kind: "usage",
        id: "c1",
        promptTokens: 3,
        completionTokens: 1,
        totalPromptTokens: 3,
        totalCompletionTokens: 1,
      },
    ]);
  });
});
