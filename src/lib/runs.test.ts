import { beforeEach, describe, expect, it, vi } from "vitest";

import { appendRunMessage, createRun } from "@/lib/runs";

const mocks = vi.hoisted(() => ({
  appendUserMessage: vi.fn(),
  createConversation: vi.fn(),
  listAgents: vi.fn(),
  hasAgent: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
  appendUserMessage: mocks.appendUserMessage,
  createConversation: mocks.createConversation,
  readMeta: vi.fn(),
  readEvents: vi.fn(),
}));

vi.mock("@/lib/agents", () => ({
  listAgents: mocks.listAgents,
  hasAgent: mocks.hasAgent,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.appendUserMessage.mockResolvedValue(undefined);
  mocks.createConversation.mockResolvedValue(undefined);
  mocks.listAgents.mockResolvedValue([{ name: "scribe", description: "ex" }]);
  mocks.hasAgent.mockReturnValue(true);
});

describe("createRun", () => {
  it("creates a conversation with the first message and agent", async () => {
    const result = await createRun("ex-hello", "scribe");

    expect(result.status).toBe(202);
    expect(result.body.id).toMatch(/^wc-harness-/);
    const id = result.body.id as string;
    expect(mocks.createConversation).toHaveBeenCalledWith(
      id,
      "ex-hello",
      "scribe",
    );
  });

  it("rejects an unknown agent before creating", async () => {
    mocks.hasAgent.mockReturnValue(false);

    await expect(createRun("ex-hello", "ex-missing")).rejects.toThrow(
      "unknown agent",
    );
    expect(mocks.createConversation).not.toHaveBeenCalled();
  });

  it("propagates a createConversation failure", async () => {
    mocks.createConversation.mockRejectedValue(new Error("db down"));

    await expect(createRun("ex-hello", "scribe")).rejects.toThrow("db down");
  });
});

describe("appendRunMessage", () => {
  it("appends the message and agent", async () => {
    await appendRunMessage("wc-harness-ex", "ex-next", "scribe");

    expect(mocks.appendUserMessage).toHaveBeenCalledWith(
      "wc-harness-ex",
      "ex-next",
      "scribe",
    );
  });

  it("rejects an unknown agent before appending", async () => {
    mocks.hasAgent.mockReturnValue(false);

    await expect(
      appendRunMessage("wc-harness-ex", "ex-next", "ex-missing"),
    ).rejects.toThrow("unknown agent");
    expect(mocks.appendUserMessage).not.toHaveBeenCalled();
  });
});
