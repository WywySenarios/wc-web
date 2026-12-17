import { afterEach, describe, expect, it, vi } from "vitest";

import {
  emitPlanChanged,
  isPlanToolResult,
  PLAN_CHANGED_EVENT,
} from "@/lib/plan-events";
import type { HarnessEvent } from "@/lib/types";

describe("isPlanToolResult", () => {
  it.each([
    [{ type: "tool_result", name: "create-plan", exit: 0 }],
    [{ type: "tool_result", name: "edit-plan", exit: 0 }],
  ] as HarnessEvent[][])("accepts %j", (event) => {
    expect(isPlanToolResult(event)).toBe(true);
  });

  it.each([
    [{ type: "tool_call", name: "create-plan", args: "{}" }],
    [{ type: "tool_result", name: "task", exit: 0 }],
    [{ type: "tool_result", name: "read-plan", exit: 0 }],
    [{ type: "assistant_message", text: "ex-text" }],
  ] as HarnessEvent[][])("rejects %j", (event) => {
    expect(isPlanToolResult(event)).toBe(false);
  });
});

describe("emitPlanChanged", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("dispatches the session id", () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });

    emitPlanChanged("ex-session");

    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const event = dispatchEvent.mock.calls[0]?.[0] as CustomEvent;
    expect(event.type).toBe(PLAN_CHANGED_EVENT);
    expect(event.detail).toEqual({ sessionId: "ex-session" });
  });
});
