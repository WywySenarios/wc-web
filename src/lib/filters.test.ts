import { describe, expect, it } from "vitest";

import { BadRequest } from "@/lib/errors";
import { parseRunFilters, runFiltersQuery } from "@/lib/filters";

describe("parseRunFilters", () => {
  it("parses date and source filters", () => {
    const filters = parseRunFilters(
      new URLSearchParams("from=2026-01-02&to=2026-01-03&source=subagent"),
    );
    expect(filters).toEqual({
      from: "2026-01-02",
      to: "2026-01-03",
      source: "subagent",
    });
  });

  it("ignores empty values", () => {
    expect(parseRunFilters(new URLSearchParams("from=&to=&source="))).toEqual(
      {},
    );
  });

  it("rejects malformed or impossible dates", () => {
    expect(() =>
      parseRunFilters(new URLSearchParams("from=2026-13-01")),
    ).toThrow(BadRequest);
    expect(() => parseRunFilters(new URLSearchParams("to=ex-date"))).toThrow(
      BadRequest,
    );
  });

  it("rejects a reversed date range", () => {
    expect(() =>
      parseRunFilters(new URLSearchParams("from=2026-02-01&to=2026-01-01")),
    ).toThrow(BadRequest);
  });

  it("rejects an unknown source", () => {
    expect(() => parseRunFilters(new URLSearchParams("source=other"))).toThrow(
      BadRequest,
    );
  });
});

describe("runFiltersQuery", () => {
  it("serializes only set filters", () => {
    expect(runFiltersQuery({ from: "2026-01-01", source: "manual" })).toBe(
      "from=2026-01-01&source=manual",
    );
    expect(runFiltersQuery({})).toBe("");
  });
});
