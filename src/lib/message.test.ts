import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { MAX_MESSAGE_LENGTH, parseMessageBody } from "@/lib/message";

describe("parseMessageBody", () => {
  it("trims a string message", () => {
    expect(parseMessageBody({ message: "  ex-hello  " })).toEqual({
      message: "ex-hello",
    });
  });

  it("throws on a message over the limit", () => {
    expect(() =>
      parseMessageBody({ message: "x".repeat(MAX_MESSAGE_LENGTH + 1) }),
    ).toThrow(ZodError);
  });

  it("accepts a message at the limit", () => {
    const message = "x".repeat(MAX_MESSAGE_LENGTH);
    expect(parseMessageBody({ message })).toEqual({ message });
  });
});
