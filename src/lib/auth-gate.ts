import { json } from "@/lib/http";

const MAX_NEXT_LENGTH = 2048;
const CONTROL_OR_BACKSLASH = /[\\\u0000-\u001f\u007f]/;

const PUBLIC_EXACT_PATHS = new Set([
  "/login",
  "/api/health",
  "/api/ready",
  "/favicon.ico",
]);

/** Collapse trailing slashes so `/login/` and `/login` match the same rules. */
export function normalizePath(pathname: string): string {
  if (pathname.length <= 1) return pathname || "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed || "/";
}

export function isLoginPath(pathname: string): boolean {
  return normalizePath(pathname) === "/login";
}

export function isApiPath(pathname: string): boolean {
  const path = normalizePath(pathname);
  return path === "/api" || path.startsWith("/api/");
}

/**
 * Routes reachable without a session. Dev assets are only public when the
 * caller flags the request as a development request.
 */
export function isPublicPath(
  pathname: string,
  options: { dev?: boolean } = {},
): boolean {
  const path = normalizePath(pathname);
  if (PUBLIC_EXACT_PATHS.has(path)) return true;
  if (path === "/api/auth" || path.startsWith("/api/auth/")) return true;
  if (path.startsWith("/_astro/")) return true;
  if (options.dev) {
    if (
      path.startsWith("/@vite/") ||
      path.startsWith("/@fs/") ||
      path.startsWith("/@id/") ||
      path.startsWith("/@react-refresh") ||
      path.startsWith("/src/") ||
      path.startsWith("/node_modules/")
    ) {
      return true;
    }
  }
  return false;
}

/** Reject open redirects and login loops while keeping path, query, and hash. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || value.length > MAX_NEXT_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (CONTROL_OR_BACKSLASH.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, "http://wc.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://wc.invalid") return null;
  if (url.pathname.startsWith("//")) return null;
  if (normalizePath(url.pathname) === "/login") return null;

  const next = `${url.pathname}${url.search}${url.hash}`;
  return next.length <= MAX_NEXT_LENGTH ? next : null;
}

/** Response for an unauthenticated request: 401 for API, redirect for pages. */
export function unauthorizedResponse(pathname: string, search = ""): Response {
  if (isApiPath(pathname)) return json({ error: "unauthorized" }, 401);

  const next = safeNextPath(`${pathname}${search}`);
  const location =
    next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login";
  return new Response(null, {
    status: 302,
    headers: { location },
  });
}
