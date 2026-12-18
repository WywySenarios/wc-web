import { describe, expect, it } from "vitest";
import { ZodError } from "zod";

import {
  MAX_AGENT_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_MODEL_LENGTH,
  MAX_PROJECT_LENGTH,
  MAX_REASONING_EFFORT_LENGTH,
  parseMessageBody,
} from "@/lib/message";

describe("parseMessageBody", () => {
  it("trims the message, agent, project, and model", () => {
    expect(
      parseMessageBody({
        message: "  ex-hello  ",
        agent: "  scribe  ",
        project: "  wc  ",
        model: "  ex-model  ",
      }),
    ).toEqual({
      message: "ex-hello",
      agent: "scribe",
      project: "wc",
      model: "ex-model",
    });
  });

  it("throws on a message over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "x".repeat(MAX_MESSAGE_LENGTH + 1),
        agent: "scribe",
        project: "wc",
        model: "ex-model",
      }),
    ).toThrow(ZodError);
  });

  it("accepts a message at the limit", () => {
    const message = "x".repeat(MAX_MESSAGE_LENGTH);
    expect(
      parseMessageBody({
        message,
        agent: "scribe",
        project: "wc",
        model: "ex-model",
      }),
    ).toEqual({
      message,
      agent: "scribe",
      project: "wc",
      model: "ex-model",
    });
  });

  it("requires an agent", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        project: "wc",
        model: "ex-model",
      }),
    ).toThrow(ZodError);
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "  ",
        project: "wc",
        model: "ex-model",
      }),
    ).toThrow(ZodError);
  });

  it("throws on an agent over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "x".repeat(MAX_AGENT_LENGTH + 1),
        project: "wc",
        model: "ex-model",
      }),
    ).toThrow(ZodError);
  });

  it("requires a project", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        model: "ex-model",
      }),
    ).toThrow(ZodError);
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        project: "  ",
        model: "ex-model",
      }),
    ).toThrow(ZodError);
  });

  it("throws on a project over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        project: "x".repeat(MAX_PROJECT_LENGTH + 1),
        model: "ex-model",
      }),
    ).toThrow(ZodError);
  });

  it("requires a model", () => {
    expect(() =>
      parseMessageBody({ message: "ex-hello", agent: "scribe", project: "wc" }),
    ).toThrow(ZodError);
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        project: "wc",
        model: "  ",
      }),
    ).toThrow(ZodError);
  });

  it("throws on a model over the limit", () => {
    expect(() =>
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        project: "wc",
        model: "x".repeat(MAX_MODEL_LENGTH + 1),
      }),
    ).toThrow(ZodError);
  });
});

describe("parseMessageBody reasoning_effort", () => {
  it("accepts and trims an optional reasoning_effort", () => {
    expect(
      parseMessageBody({
        message: "ex-hello",
        agent: "scribe",
        project: "wc",
        model: "ex-model",
        reasoning_effort: "  none  ",
      }),
    ).toEqual({
      message: "ex-hello",
      agent: "scribe",
      project: "wc",
      model: "ex-model",
      reasoning_effort: "none",
    });
  });

  it("rejects blank or oversized reasoning_effort", () => {
    const base = {
      message: "ex-hello",
      agent: "scribe",
      project: "wc",
      model: "ex-model",
    };
    expect(() => parseMessageBody({ ...base, reasoning_effort: "  " })).toThrow(
      ZodError,
    );
    expect(() =>
      parseMessageBody({
        ...base,
        reasoning_effort: "x".repeat(MAX_REASONING_EFFORT_LENGTH + 1),
      }),
    ).toThrow(ZodError);
  });
});
