import { describe, expect, it } from "vitest";

import { BadRequest } from "@/lib/errors";
import { errorResponse, readMessage } from "@/lib/http";

function jsonRequest(body: string): Request {
  return new Request("http://localhost/message", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

describe("readMessage", () => {
  it("returns the trimmed message, agent, project, and model", async () => {
    await expect(
      readMessage(
        jsonRequest(
          JSON.stringify({
            message: "  ex-hello  ",
            agent: " scribe ",
            project: " wc ",
            model: " ex-model ",
          }),
        ),
      ),
    ).resolves.toEqual({
      message: "ex-hello",
      agent: "scribe",
      project: "wc",
      model: "ex-model",
    });
  });

  it("accepts a trimmed reasoning_effort", async () => {
    await expect(
      readMessage(
        jsonRequest(
          JSON.stringify({
            message: "ex-hello",
            agent: "scribe",
            project: "wc",
            model: "ex-model",
            reasoning_effort: " none ",
          }),
        ),
      ),
    ).resolves.toEqual({
      message: "ex-hello",
      agent: "scribe",
      project: "wc",
      model: "ex-model",
      reasoning_effort: "none",
    });
  });

  it("throws BadRequest on malformed JSON", async () => {
    await expect(readMessage(jsonRequest("{"))).rejects.toBeInstanceOf(
      BadRequest,
    );
  });

  it("throws BadRequest on a missing or blank message", async () => {
    await expect(
      readMessage(jsonRequest(JSON.stringify({}))),
    ).rejects.toBeInstanceOf(BadRequest);
    await expect(
      readMessage(
        jsonRequest(
          JSON.stringify({ message: "  ", agent: "scribe", project: "wc" }),
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequest);
  });

  it("throws BadRequest without an agent", async () => {
    await expect(
      readMessage(
        jsonRequest(JSON.stringify({ message: "ex-hello", project: "wc" })),
      ),
    ).rejects.toBeInstanceOf(BadRequest);
  });

  it("throws BadRequest without a project", async () => {
    await expect(
      readMessage(
        jsonRequest(JSON.stringify({ message: "ex-hello", agent: "scribe" })),
      ),
    ).rejects.toBeInstanceOf(BadRequest);
  });

  it("throws BadRequest without a model", async () => {
    await expect(
      readMessage(
        jsonRequest(
          JSON.stringify({
            message: "ex-hello",
            agent: "scribe",
            project: "wc",
          }),
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequest);
  });
});

describe("errorResponse", () => {
  it("maps BadRequest to 400", async () => {
    const response = errorResponse(new BadRequest("ex-bad"));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "ex-bad" });
  });

  it("maps other errors to 500", async () => {
    const response = errorResponse(new Error("ex-boom"));
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "ex-boom" });
  });
});
