import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import {
  MAX_AGENT_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_PROJECT_LENGTH,
  parseMessageBody,
} from "@/lib/message";

describe("parseMessageBody", () => {
  it("trims the message, agent, and project", () => {
    expect(
      parseMessageBody({
        message: "  ex-hello  ",
        agent: "  scribe  ",
        project: "  wc  ",
      }),
    ).toEqual({ message: "ex-hello", agent: "scribe", project: "wc" });
  });

  it("throws on a message over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "x".repeat(MAX_MESSAGE_LENGTH + 1),
        agent: "scribe",
        project: "wc",
      }),
    ).toThrow(ZodError);
  });

  it("accepts a message at the limit", () => {
    const message = "x".repeat(MAX_MESSAGE_LENGTH);
    expect(
      parseMessageBody({ message, agent: "scribe", project: "wc" }),
    ).toEqual({
      message,
      agent: "scribe",
      project: "wc",
    });
  });

  it("requires an agent", () => {
    expect(() =>
      parseMessageBody({ message: "ex-hello", project: "wc" }),
    ).toThrow(ZodError);
    expect(() =>
      parseMessageBody({ message: "ex-hello", agent: "  ", project: "wc" }),
    ).toThrow(ZodError);
  });

  it("throws on an agent over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "x".repeat(MAX_AGENT_LENGTH + 1),
        project: "wc",
      }),
    ).toThrow(ZodError);
  });

  it("requires a project", () => {
    expect(() =>
      parseMessageBody({ message: "ex-hello", agent: "scribe" }),
    ).toThrow(ZodError);
    expect(() =>
      parseMessageBody({ message: "ex-hello", agent: "scribe", project: "  " }),
    ).toThrow(ZodError);
  });

  it("throws on a project over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        project: "x".repeat(MAX_PROJECT_LENGTH + 1),
      }),
    ).toThrow(ZodError);
  });
});
