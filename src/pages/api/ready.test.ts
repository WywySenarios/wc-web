import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  databaseConfig: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/lib/config", () => ({
  databaseConfig: mocks.databaseConfig,
}));

vi.mock("@/lib/db", () => ({ query: mocks.query }));

import { GET } from "@/pages/api/ready";

async function request(): Promise<Response> {
  return GET({} as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.databaseConfig.mockReturnValue({});
  mocks.query.mockResolvedValue({ rows: [] });
});

describe("GET /api/ready", () => {
  it("returns 200 when the config and database are valid", async () => {
    const response = await request();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("returns 503 when the database config is invalid", async () => {
    mocks.databaseConfig.mockImplementation(() => {
      throw new Error("DATABASE_HOST is required");
    });

    const response = await request();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "DATABASE_HOST is required",
    });
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("returns 503 without echoing database details", async () => {
    mocks.query.mockRejectedValue(new Error("connection refused"));

    const response = await request();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "database unavailable",
    });
  });
});
