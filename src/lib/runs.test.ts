import { beforeEach, describe, expect, it, vi } from "vitest";

import { createRun } from "@/lib/runs";

const mocks = vi.hoisted(() => ({
  createConversation: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
  createConversation: mocks.createConversation,
  readMeta: vi.fn(),
  readEvents: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createConversation.mockResolvedValue(undefined);
});

describe("createRun", () => {
  it("creates a conversation with the first message and returns 202", async () => {
    const result = await createRun("ex-hello");

    expect(result.status).toBe(202);
    expect(result.body.id).toMatch(/^wc-harness-/);
    const id = result.body.id as string;
    expect(mocks.createConversation).toHaveBeenCalledWith(id, "ex-hello");
  });

  it("propagates a createConversation failure", async () => {
    mocks.createConversation.mockRejectedValue(new Error("db down"));

    await expect(createRun("ex-hello")).rejects.toThrow("db down");
  });
});
