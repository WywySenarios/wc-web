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
    await expect(readMessage(jsonRequest("{"))).rejects.toThrow();
  });

  it("throws BadRequest on a missing or blank message", async () => {
    await expect(
      readMessage(jsonRequest(JSON.stringify({}))),
    ).rejects.toThrow();
    await expect(
      readMessage(
        jsonRequest(
          JSON.stringify({ message: "  ", agent: "scribe", project: "wc" }),
        ),
      ),
    ).rejects.toThrow();
  });

  it("throws BadRequest without an agent", async () => {
    await expect(
      readMessage(
        jsonRequest(JSON.stringify({ message: "ex-hello", project: "wc" })),
      ),
    ).rejects.toThrow();
  });

  it("throws BadRequest without a project", async () => {
    await expect(
      readMessage(
        jsonRequest(JSON.stringify({ message: "ex-hello", agent: "scribe" })),
      ),
    ).rejects.toThrow();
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
    ).rejects.toThrow();
  });
});

describe("errorResponse", () => {
  it("maps invalid requests to 400", () => {
    const response = errorResponse(new BadRequest("ex-bad"));
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns a generic 500 without echoing internal error details", async () => {
    const response = errorResponse(new Error("ex-internal-secret"));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("ex-internal-secret");
  });
});
