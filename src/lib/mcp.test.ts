import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
const configMocks = vi.hoisted(() => ({ configuredServerNames: vi.fn() }));

vi.mock("@/lib/db", () => ({ query: mocks.query }));
vi.mock("@/lib/mcp-config", () => ({
  configuredServerNames: configMocks.configuredServerNames,
}));

import { listMCPStatuses, readSessionMCP } from "@/lib/mcp";

const row = {
  session_id: "wc-harness-ex",
  server: "wywy-docs",
  url: "http://127.0.0.1:2530/sse",
  transport: "sse",
  status: "connected",
  tool_count: 2,
  tools: ["wywy-docs_search_docs", "wywy-docs_get_doc"],
  error: "",
  duration_ms: "12",
  updated_at: new Date("2026-12-13T12:00:00Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
  configMocks.configuredServerNames.mockResolvedValue(["wywy-docs"]);
});

describe("listMCPStatuses", () => {
  it("maps rows and reads the latest per server", async () => {
    mocks.query.mockResolvedValue({ rows: [row] });

    await expect(listMCPStatuses()).resolves.toEqual([
      {
        sessionId: "wc-harness-ex",
        server: "wywy-docs",
        url: "http://127.0.0.1:2530/sse",
        transport: "sse",
        status: "connected",
        toolCount: 2,
        tools: ["wywy-docs_search_docs", "wywy-docs_get_doc"],
        error: "",
        durationMs: 12,
        updatedAt: "2026-12-13T12:00:00.000Z",
      },
    ]);
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("DISTINCT ON (server)"),
      [100, ["wywy-docs"]],
    );
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("WHERE server = ANY($2::text[])"),
      expect.any(Array),
    );
  });

  it("returns nothing when no servers are configured", async () => {
    configMocks.configuredServerNames.mockResolvedValue([]);

    await expect(listMCPStatuses()).resolves.toEqual([]);

    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("clamps the limit", async () => {
    mocks.query.mockResolvedValue({ rows: [] });

    await listMCPStatuses(10_000);

    expect(mocks.query).toHaveBeenCalledWith(expect.any(String), [
      200,
      ["wywy-docs"],
    ]);
  });
});

describe("readSessionMCP", () => {
  it("rejects an invalid session id", async () => {
    await expect(readSessionMCP("Bad!")).rejects.toThrow("invalid run id");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("returns nothing when no servers are configured", async () => {
    configMocks.configuredServerNames.mockResolvedValue([]);

    await expect(readSessionMCP("wc-harness-ex")).resolves.toEqual([]);

    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("queries one session", async () => {
    mocks.query.mockResolvedValue({ rows: [row] });

    await readSessionMCP("wc-harness-ex");

    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining(
        "WHERE session_id = $1 AND server = ANY($2::text[])",
      ),
      ["wc-harness-ex", ["wywy-docs"]],
    );
  });
});
