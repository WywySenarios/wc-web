import { afterEach, describe, expect, it, vi } from "vitest";

import { publishRun } from "@/lib/events";

const EVENT_URL = "http://wc-run-eventsource-svc.argo-events.svc:12000/wc-run";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function stubConfig(): void {
  vi.stubEnv("WC_WEB_EVENT_URL", EVENT_URL);
  vi.stubEnv("WC_WEB_EVENT_TOKEN", "ex-token");
}

describe("publishRun", () => {
  it("posts the session id with a bearer token", async () => {
    stubConfig();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await publishRun("ex-session");

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(EVENT_URL);
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer ex-token",
      },
      body: JSON.stringify({ session_id: "ex-session" }),
    });
  });

  it("throws on a non-2xx response", async () => {
    stubConfig();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(publishRun("ex-session")).rejects.toThrow("401");
  });

  it("throws when the event config is missing", async () => {
    vi.stubEnv("WC_WEB_EVENT_URL", "");
    vi.stubEnv("WC_WEB_EVENT_TOKEN", "");

    await expect(publishRun("ex-session")).rejects.toThrow(
      "WC_WEB_EVENT_URL and WC_WEB_EVENT_TOKEN are required",
    );
  });
});
