/** Render an unknown error as a message string. */
export function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** An error with an explicit HTTP status, stable code, and safe public message. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** An error that maps to an HTTP 400 response. */
export class BadRequest extends HttpError {
  constructor(message: string) {
    super(400, "bad_request", message);
  }
}

/** Deployment/configuration is invalid or incomplete. */
export class ConfigError extends HttpError {
  constructor(message: string) {
    super(503, "config_invalid", message);
  }
}

/** Authentication backend could not be reached or failed unexpectedly. */
export class AuthUnavailableError extends HttpError {
  constructor(options?: { cause?: unknown }) {
    super(503, "auth_unavailable", "authentication unavailable", options);
  }
}

export type ProviderFailureKind =
  | "auth"
  | "rate_limit"
  | "timeout"
  | "network"
  | "upstream"
  | "invalid_response";

export interface ProviderFailure {
  provider: string;
  code: ProviderFailureKind;
}

/** Upstream LLM provider failure. */
export class ProviderError extends HttpError {
  readonly provider: string;
  readonly kind: ProviderFailureKind;
  readonly upstreamStatus?: number;

  constructor(
    provider: string,
    kind: ProviderFailureKind,
    upstreamStatus?: number,
    options?: { cause?: unknown },
  ) {
    const statusPart =
      upstreamStatus === undefined ? "" : ` (HTTP ${upstreamStatus})`;
    super(
      502,
      `provider_${kind}`,
      `provider ${provider} model list failed${statusPart}`,
      options,
    );
    this.provider = provider;
    this.kind = kind;
    this.upstreamStatus = upstreamStatus;
  }
}
