import { beforeEach, describe, expect, it, vi } from "vitest";

import { createRun } from "@/lib/runs";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  finishSession: vi.fn(),
  publishRun: vi.fn(),
}));

vi.mock("@/lib/store", () => ({
  createSession: mocks.createSession,
  finishSession: mocks.finishSession,
  readMeta: vi.fn(),
  readEvents: vi.fn(),
}));

vi.mock("@/lib/events", () => ({
  publishRun: mocks.publishRun,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createSession.mockResolvedValue(undefined);
  mocks.finishSession.mockResolvedValue(undefined);
  mocks.publishRun.mockResolvedValue(undefined);
});

describe("createRun", () => {
  it("creates a pending session and publishes its event", async () => {
    const result = await createRun();

    expect(result.status).toBe(202);
    expect(result.body.id).toMatch(/^wc-harness-/);
    const id = result.body.id as string;
    expect(mocks.createSession).toHaveBeenCalledWith(id);
    expect(mocks.publishRun).toHaveBeenCalledWith(id);
    expect(mocks.finishSession).not.toHaveBeenCalled();
  });

  it("marks the session failed and returns 502 when publishing fails", async () => {
    mocks.publishRun.mockRejectedValue(new Error("boom"));

    const result = await createRun();

    expect(result).toEqual({ status: 502, body: { error: "boom" } });
    const id = mocks.createSession.mock.calls[0][0];
    expect(mocks.finishSession).toHaveBeenCalledWith(id, "failed");
  });

  it("propagates a createSession failure", async () => {
    mocks.createSession.mockRejectedValue(new Error("db down"));

    await expect(createRun()).rejects.toThrow("db down");
  });
});
