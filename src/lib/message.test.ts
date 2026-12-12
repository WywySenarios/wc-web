import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import {
  MAX_AGENT_LENGTH,
  MAX_MESSAGE_LENGTH,
  parseMessageBody,
} from "@/lib/message";

describe("parseMessageBody", () => {
  it("trims the message and agent", () => {
    expect(
      parseMessageBody({ message: "  ex-hello  ", agent: "  scribe  " }),
    ).toEqual({ message: "ex-hello", agent: "scribe" });
  });

  it("throws on a message over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "x".repeat(MAX_MESSAGE_LENGTH + 1),
        agent: "scribe",
      }),
    ).toThrow(ZodError);
  });

  it("accepts a message at the limit", () => {
    const message = "x".repeat(MAX_MESSAGE_LENGTH);
    expect(parseMessageBody({ message, agent: "scribe" })).toEqual({
      message,
      agent: "scribe",
    });
  });

  it("requires an agent", () => {
    expect(() => parseMessageBody({ message: "ex-hello" })).toThrow(ZodError);
    expect(() =>
      parseMessageBody({ message: "ex-hello", agent: "  " }),
    ).toThrow(ZodError);
  });

  it("throws on an agent over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "x".repeat(MAX_AGENT_LENGTH + 1),
      }),
    ).toThrow(ZodError);
  });
});
