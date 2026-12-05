import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  eventConfig: vi.fn(),
  databaseConfig: vi.fn(),
  query: vi.fn(),
}));

vi.mock("@/lib/config", () => ({
  eventConfig: mocks.eventConfig,
  databaseConfig: mocks.databaseConfig,
}));

vi.mock("@/lib/db", () => ({ query: mocks.query }));

import { GET } from "@/pages/api/ready";

async function request(): Promise<Response> {
  return GET({} as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.eventConfig.mockReturnValue({ url: "http://example.test", token: "x" });
  mocks.databaseConfig.mockReturnValue({});
  mocks.query.mockResolvedValue({ rows: [] });
});

describe("GET /api/ready", () => {
  it("returns 200 when the config and database are valid", async () => {
    const response = await request();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("returns 503 when the event config is invalid", async () => {
    mocks.eventConfig.mockImplementation(() => {
      throw new Error("WC_WEB_EVENT_URL and WC_WEB_EVENT_TOKEN are required");
    });

    const response = await request();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: "WC_WEB_EVENT_URL and WC_WEB_EVENT_TOKEN are required",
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
