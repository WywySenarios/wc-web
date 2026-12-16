import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { MAX_NAME_LENGTH, parseRenameBody } from "@/lib/name";

describe("parseRenameBody", () => {
  it("trims the name", () => {
    expect(parseRenameBody({ name: "  ex-title  " })).toEqual({
      name: "ex-title",
    });
  });

  it("requires a non-blank name", () => {
    expect(() => parseRenameBody({})).toThrow(ZodError);
    expect(() => parseRenameBody({ name: "  " })).toThrow(ZodError);
  });

  it("throws on a name over the limit", () => {
    expect(() =>
      parseRenameBody({ name: "x".repeat(MAX_NAME_LENGTH + 1) }),
    ).toThrow(ZodError);
  });

  it("accepts a name at the limit", () => {
    const name = "x".repeat(MAX_NAME_LENGTH);
    expect(parseRenameBody({ name })).toEqual({ name });
  });
});
