import { beforeEach, describe, expect, it, vi } from "vitest";

import { createRun } from "@/lib/runs";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
  createSession: mocks.createSession,
  readMeta: vi.fn(),
  readEvents: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createSession.mockResolvedValue(undefined);
});

describe("createRun", () => {
  it("inserts a pending session and returns 202", async () => {
    const result = await createRun();

    expect(result.status).toBe(202);
    expect(result.body.id).toMatch(/^wc-harness-/);
    const id = result.body.id as string;
    expect(mocks.createSession).toHaveBeenCalledWith(id);
  });

  it("propagates a createSession failure", async () => {
    mocks.createSession.mockRejectedValue(new Error("db down"));

    await expect(createRun()).rejects.toThrow("db down");
  });
});
