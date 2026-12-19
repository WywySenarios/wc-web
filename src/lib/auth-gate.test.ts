import { describe, expect, it } from "vitest";

import {
  isApiPath,
  isLoginPath,
  isPublicPath,
  normalizePath,
  safeNextPath,
  unauthorizedResponse,
} from "@/lib/auth-gate";

describe("normalizePath", () => {
  it("collapses trailing slashes but keeps root", () => {
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("")).toBe("/");
    expect(normalizePath("/login/")).toBe("/login");
    expect(normalizePath("/sessions/abc///")).toBe("/sessions/abc");
  });
});

describe("isPublicPath", () => {
  it("allows login, auth endpoints, probes, and static assets", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/login/")).toBe(true);
    expect(isPublicPath("/api/auth")).toBe(true);
    expect(isPublicPath("/api/auth/get-session")).toBe(true);
    expect(isPublicPath("/api/auth/static-token/sign-in")).toBe(true);
    expect(isPublicPath("/api/health")).toBe(true);
    expect(isPublicPath("/api/ready")).toBe(true);
    expect(isPublicPath("/_astro/app.css")).toBe(true);
    expect(isPublicPath("/favicon.ico")).toBe(true);
  });

  it("protects app pages and API routes", () => {
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/new")).toBe(false);
    expect(isPublicPath("/mcp")).toBe(false);
    expect(isPublicPath("/sessions/abc")).toBe(false);
    expect(isPublicPath("/api/sessions")).toBe(false);
    expect(isPublicPath("/api/models")).toBe(false);
    expect(isPublicPath("/api/health/extra")).toBe(false);
    expect(isPublicPath("/login-other")).toBe(false);
    expect(isPublicPath("/api/auth-other")).toBe(false);
  });

  it("only allows dev assets when flagged as development", () => {
    expect(isPublicPath("/src/components/AppShell.tsx")).toBe(false);
    expect(isPublicPath("/@vite/client")).toBe(false);
    expect(isPublicPath("/@vite/client", { dev: true })).toBe(true);
    expect(isPublicPath("/src/components/AppShell.tsx", { dev: true })).toBe(
      true,
    );
    expect(isPublicPath("/api/sessions", { dev: true })).toBe(false);
  });
});

describe("path predicates", () => {
  it("recognizes the login path and API paths", () => {
    expect(isLoginPath("/login")).toBe(true);
    expect(isLoginPath("/login/")).toBe(true);
    expect(isLoginPath("/login/extra")).toBe(false);
    expect(isApiPath("/api")).toBe(true);
    expect(isApiPath("/api/sessions")).toBe(true);
    expect(isApiPath("/api-other")).toBe(false);
    expect(isApiPath("/")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps local paths with query and hash", () => {
    expect(safeNextPath("/")).toBe("/");
    expect(safeNextPath("/sessions/abc?tab=plans#top")).toBe(
      "/sessions/abc?tab=plans#top",
    );
  });

  it("rejects external, protocol-relative, and backslash locations", () => {
    expect(safeNextPath("https://evil.example/")).toBeNull();
    expect(safeNextPath("//evil.example/")).toBeNull();
    expect(safeNextPath("/\\evil.example/")).toBeNull();
    expect(safeNextPath("sessions/abc")).toBeNull();
    expect(safeNextPath("/..//evil.example")).toBeNull();
  });

  it("rejects login loops and control characters", () => {
    expect(safeNextPath("/login")).toBeNull();
    expect(safeNextPath("/login/")).toBeNull();
    expect(safeNextPath("/login?next=/")).toBeNull();
    expect(safeNextPath("/sessions/abc/../../login")).toBeNull();
    expect(safeNextPath("/sessions/abc\r\nLocation: https://evil")).toBeNull();
    expect(safeNextPath("/sessions/\u0000")).toBeNull();
    expect(safeNextPath("/sessions/abc\\evil")).toBeNull();
  });

  it("rejects empty values and overly long values", () => {
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(`/${"a".repeat(2048)}`)).toBeNull();
  });
});

describe("unauthorizedResponse", () => {
  it("returns 401 JSON for API requests", async () => {
    const response = unauthorizedResponse("/api/sessions");

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it("redirects pages to login with a sanitized next path", () => {
    const response = unauthorizedResponse("/sessions/abc", "?x=1");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `/login?next=${encodeURIComponent("/sessions/abc?x=1")}`,
    );
  });

  it("drops invalid next paths instead of redirecting off-site", () => {
    const response = unauthorizedResponse("//evil.example", "");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login");
    const rootResponse = unauthorizedResponse("/");
    expect(rootResponse.headers.get("location")).toBe("/login");
  });
});
