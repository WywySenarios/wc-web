import { describe, expect, it } from "vitest";

import {
  MAX_TOKEN_LENGTH,
  SHARED_USER_ID,
  STATIC_TOKEN_SIGN_IN_PATH,
  authOptions,
  createAuth,
  createAuthenticateRequest,
  resolveTrustedOrigins,
  tokensMatch,
  type SessionLookupResult,
} from "@/lib/auth";

const TEST_TOKEN = "test-token-0123456789abcdef0123456789abcdef";
const TEST_SECRET = "test-secret-0123456789abcdef0123456789abcdef";
const ORIGIN = "http://localhost:4321";
const BASE_PATH = "/api/auth";

function createTestAuth(token = TEST_TOKEN) {
  return createAuth({ token, secret: TEST_SECRET, baseURL: ORIGIN });
}

function signInRequest(token: unknown): Request {
  return new Request(`${ORIGIN}${BASE_PATH}${STATIC_TOKEN_SIGN_IN_PATH}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: ORIGIN,
      "user-agent": "vitest",
    },
    body: JSON.stringify({ token }),
  });
}

function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");
}

describe("tokensMatch", () => {
  it("accepts only the exact token", () => {
    expect(tokensMatch(TEST_TOKEN, TEST_TOKEN)).toBe(true);
    expect(tokensMatch(`${TEST_TOKEN}x`, TEST_TOKEN)).toBe(false);
    expect(tokensMatch(TEST_TOKEN.slice(0, -1), TEST_TOKEN)).toBe(false);
  });

  it("fails closed for empty or oversized values", () => {
    expect(tokensMatch("", "")).toBe(false);
    expect(tokensMatch("", TEST_TOKEN)).toBe(false);
    expect(tokensMatch(TEST_TOKEN, "")).toBe(false);
    expect(tokensMatch("a".repeat(MAX_TOKEN_LENGTH + 1), TEST_TOKEN)).toBe(
      false,
    );
    expect(
      tokensMatch("a".repeat(MAX_TOKEN_LENGTH), "a".repeat(MAX_TOKEN_LENGTH)),
    ).toBe(true);
  });
});

describe("Better Auth static-token sign-in", () => {
  it("issues stateless session cookies for the valid token", async () => {
    const auth = createTestAuth();
    const response = await auth.handler(signInRequest(TEST_TOKEN));

    expect(response.status).toBe(200);
    const body = (await response.json()) as { user: { id: string } };
    expect(body.user.id).toBe(SHARED_USER_ID);
    expect(JSON.stringify(body)).not.toContain(TEST_TOKEN);

    const setCookie = response.headers.getSetCookie().join("\n");
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/session_token=/);
    expect(setCookie).toMatch(/session_data=/);

    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookieHeader(response) }),
    });
    expect(session?.user.id).toBe(SHARED_USER_ID);
  });

  it("keeps cookies valid in a fresh instance with no stored session", async () => {
    const first = createTestAuth();
    const signIn = await first.handler(signInRequest(TEST_TOKEN));
    const cookie = cookieHeader(signIn);

    const second = createTestAuth();
    const session = await second.api.getSession({
      headers: new Headers({ cookie }),
    });

    expect(session?.user.id).toBe(SHARED_USER_ID);
  });

  it("rejects a wrong token without echoing it", async () => {
    const auth = createTestAuth();
    const wrong = "definitely-not-the-token";
    const response = await auth.handler(signInRequest(wrong));
    const body = await response.text();

    expect(response.status).toBe(401);
    expect(body).not.toContain(wrong);
    expect(body).not.toContain(TEST_TOKEN);
    expect(response.headers.getSetCookie()).toHaveLength(0);
  });

  it("rejects a token longer than the limit", async () => {
    const auth = createTestAuth();
    const oversized = "a".repeat(MAX_TOKEN_LENGTH + 1);
    const response = await auth.handler(signInRequest(oversized));

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(await response.text()).not.toContain(oversized);
  });

  it("fails closed when no token is configured", async () => {
    const auth = createTestAuth("");
    const response = await auth.handler(signInRequest("anything"));

    expect(response.status).toBe(503);
    expect(response.headers.getSetCookie()).toHaveLength(0);
    expect(await response.text()).not.toContain("anything");
  });

  it("does not echo tokens in schema validation errors", async () => {
    const auth = createTestAuth();
    const response = await auth.handler(signInRequest(12345));
    const body = await response.text();

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(body).not.toContain(TEST_TOKEN);
  });

  it("clears the session cookies on JSON sign-out", async () => {
    const auth = createTestAuth();
    const signIn = await auth.handler(signInRequest(TEST_TOKEN));
    const cookie = cookieHeader(signIn);

    const response = await auth.handler(
      new Request(`${ORIGIN}${BASE_PATH}/sign-out`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: ORIGIN,
          cookie,
          "user-agent": "vitest",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(200);
    const setCookie = response.headers.getSetCookie().join("\n");
    expect(setCookie).toMatch(/session_token=;.*Max-Age=0/i);
    expect(setCookie).toMatch(/session_data=;.*Max-Age=0/i);

    const cleared = response.headers
      .getSetCookie()
      .map((entry) => entry.split(";", 1)[0])
      .join("; ");
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cleared }),
    });
    expect(session).toBeNull();
  });
});

describe("auth options", () => {
  it("allows the localhost alias only for local or unset base URLs", () => {
    expect(resolveTrustedOrigins(undefined)).toEqual(["http://localhost:4321"]);
    expect(resolveTrustedOrigins("http://127.0.0.1:4321")).toEqual([
      "http://127.0.0.1:4321",
      "http://localhost:4321",
    ]);
    expect(resolveTrustedOrigins("https://wc.example.com")).toEqual([
      "https://wc.example.com",
    ]);
  });

  it("uses stateless cookie cache settings with no database configured", () => {
    const options = authOptions({
      token: TEST_TOKEN,
      secret: TEST_SECRET,
      baseURL: ORIGIN,
    });

    expect("database" in options).toBe(false);
    expect(options.session.cookieCache).toMatchObject({
      enabled: true,
      strategy: "jwe",
      refreshCache: true,
    });
  });
});

describe("createAuthenticateRequest", () => {
  const cookieSession: SessionLookupResult = {
    user: { id: "cookie-user", name: "Cookie", email: "cookie@wc.local" },
    session: { id: "session-1", expiresAt: new Date("2027-01-01T00:00:00Z") },
  };

  it("accepts the static bearer token without a cookie lookup", async () => {
    let calls = 0;
    const authenticate = createAuthenticateRequest({
      token: TEST_TOKEN,
      getSession: async () => {
        calls += 1;
        return cookieSession;
      },
    });

    const result = await authenticate(
      new Headers({ authorization: `Bearer ${TEST_TOKEN}` }),
    );

    expect(result).toEqual({
      user: {
        id: SHARED_USER_ID,
        name: "Shared Token",
        email: "shared-token@wc.local",
      },
      session: null,
      method: "bearer",
    });
    expect(calls).toBe(0);
  });

  it("falls back to the Better Auth session for cookie requests", async () => {
    const authenticate = createAuthenticateRequest({
      token: TEST_TOKEN,
      getSession: async () => cookieSession,
    });

    const result = await authenticate(new Headers());
    expect(result).toEqual({
      user: cookieSession.user,
      session: cookieSession.session,
      method: "cookie",
    });
  });

  it("rejects a wrong bearer token without falling back to cookies", async () => {
    let calls = 0;
    const authenticate = createAuthenticateRequest({
      token: TEST_TOKEN,
      getSession: async () => {
        calls += 1;
        return cookieSession;
      },
    });

    await expect(
      authenticate(new Headers({ authorization: "Bearer wrong-token" })),
    ).resolves.toBeNull();
    await expect(
      authenticate(new Headers({ authorization: "Basic dXNlcjpwYXNz" })),
    ).resolves.toBeNull();
    await expect(
      authenticate(new Headers({ authorization: "" })),
    ).resolves.toBeNull();
    expect(calls).toBe(0);
  });

  it("fails closed when the configured token is empty", async () => {
    const authenticate = createAuthenticateRequest({
      token: "",
      getSession: async () => cookieSession,
    });

    await expect(
      authenticate(new Headers({ authorization: "Bearer anything" })),
    ).resolves.toBeNull();
  });

  it("rejects authentication when the session lookup fails", async () => {
    const authenticate = createAuthenticateRequest({
      token: TEST_TOKEN,
      getSession: async () => {
        throw new Error("lookup failed");
      },
    });

    await expect(authenticate(new Headers())).rejects.toThrow();
  });
});
