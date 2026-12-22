import { createHash, timingSafeEqual } from "node:crypto";

import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";

import {
  BETTER_AUTH_SECRET,
  BETTER_AUTH_URL,
  WC_AUTH_TOKEN,
} from "astro:env/server";

import { AuthUnavailableError } from "@/lib/errors";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
export const MAX_TOKEN_LENGTH = 512;
export const STATIC_TOKEN_SIGN_IN_PATH = "/static-token/sign-in";
export const SHARED_USER_ID = "shared-token";

const SHARED_USER = {
  id: SHARED_USER_ID,
  name: "Shared Token",
  email: "shared-token@wc.local",
} as const;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthSession {
  id: string;
  expiresAt: Date;
}

export interface AuthResult {
  user: AuthUser;
  session: AuthSession | null;
  method: "cookie" | "bearer";
}

export interface SessionLookupResult {
  user: AuthUser;
  session: AuthSession;
}

/** Hash both sides so comparison time does not leak token length or prefix. */
export function tokensMatch(provided: string, expected: string): boolean {
  if (
    !expected ||
    provided.length === 0 ||
    provided.length > MAX_TOKEN_LENGTH
  ) {
    return false;
  }
  const left = createHash("sha256").update(provided, "utf8").digest();
  const right = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(left, right);
}

const signInBodySchema = z.object({
  token: z.string().max(MAX_TOKEN_LENGTH),
});

function staticTokenPlugin(expectedToken: string): BetterAuthPlugin {
  return {
    id: "static-token",
    endpoints: {
      signInStaticToken: createAuthEndpoint(
        STATIC_TOKEN_SIGN_IN_PATH,
        {
          method: "POST",
          body: signInBodySchema,
        },
        async (ctx) => {
          if (!expectedToken) {
            throw APIError.from("SERVICE_UNAVAILABLE", {
              code: "AUTH_NOT_CONFIGURED",
              message: "Authentication is not configured",
            });
          }
          if (!tokensMatch(ctx.body.token, expectedToken)) {
            throw APIError.from("UNAUTHORIZED", {
              code: "INVALID_TOKEN",
              message: "Invalid token",
            });
          }

          let user =
            await ctx.context.internalAdapter.findUserById(SHARED_USER_ID);
          if (!user) {
            user = await ctx.context.internalAdapter.createUser(
              {
                ...SHARED_USER,
                emailVerified: true,
              },
              { method: "static-token" },
            );
          }

          const session = await ctx.context.internalAdapter.createSession(
            user.id,
          );
          if (!session) {
            throw APIError.from("INTERNAL_SERVER_ERROR", {
              code: "SESSION_CREATION_FAILED",
              message: "Could not create session",
            });
          }

          await setSessionCookie(ctx, { session, user });
          ctx.setHeader("cache-control", "no-store");
          return ctx.json({
            user: { id: user.id, name: user.name, email: user.email },
          });
        },
      ),
    },
  };
}

export function resolveTrustedOrigins(baseURL: string | undefined): string[] {
  const origins: string[] = [];
  if (baseURL) origins.push(new URL(baseURL).origin);
  if (
    !baseURL ||
    baseURL.startsWith("http://127.0.0.1") ||
    baseURL.startsWith("http://localhost")
  ) {
    origins.push("http://localhost:4321");
  }
  return [...new Set(origins)];
}

export function authOptions(options: {
  token: string;
  secret: string;
  baseURL?: string;
}) {
  const baseURL = options.baseURL || undefined;
  const trustedOrigins = resolveTrustedOrigins(baseURL);
  return {
    appName: "wc",
    secret: options.secret,
    ...(baseURL ? { baseURL } : {}),
    ...(trustedOrigins.length > 0 ? { trustedOrigins } : {}),
    telemetry: { enabled: false },
    session: {
      expiresIn: SESSION_MAX_AGE_SECONDS,
      cookieCache: {
        enabled: true,
        strategy: "jwe" as const,
        maxAge: SESSION_MAX_AGE_SECONDS,
        refreshCache: true,
      },
    },
    plugins: [staticTokenPlugin(options.token)],
  };
}

export function createAuth(options: {
  token: string;
  secret: string;
  baseURL?: string;
}) {
  return betterAuth(authOptions(options));
}

export const auth = createAuth({
  token: WC_AUTH_TOKEN,
  secret: BETTER_AUTH_SECRET,
  baseURL: BETTER_AUTH_URL,
});

function parseBearerToken(authorization: string): string | null {
  const match = /^Bearer[ \t]+(\S+)$/i.exec(authorization.trim());
  if (!match) return null;
  const token = match[1]!;
  return token.length <= MAX_TOKEN_LENGTH ? token : null;
}

export function createAuthenticateRequest(deps: {
  token: string;
  getSession: (headers: Headers) => Promise<SessionLookupResult | null>;
}) {
  return async function authenticateRequest(
    headers: Headers,
  ): Promise<AuthResult | null> {
    const authorization = headers.get("authorization");
    if (authorization !== null) {
      const token = parseBearerToken(authorization);
      if (!token || !tokensMatch(token, deps.token)) return null;
      return { user: { ...SHARED_USER }, session: null, method: "bearer" };
    }

    let result: SessionLookupResult | null;
    try {
      result = await deps.getSession(headers);
    } catch (err) {
      throw new AuthUnavailableError({ cause: err });
    }
    if (!result) return null;
    return {
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
      },
      session: {
        id: result.session.id,
        expiresAt: result.session.expiresAt,
      },
      method: "cookie",
    };
  };
}

export const authenticateRequest = createAuthenticateRequest({
  token: WC_AUTH_TOKEN,
  getSession: async (headers) => {
    const result = await auth.api.getSession({ headers });
    if (!result) return null;
    return { user: result.user, session: result.session };
  },
});
