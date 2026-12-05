export interface EventConfig {
  url: string;
  token: string;
}

export function eventConfig(): EventConfig {
  const url = process.env.WC_WEB_EVENT_URL;
  const token = process.env.WC_WEB_EVENT_TOKEN;
  if (!url || !token) {
    throw new Error("WC_WEB_EVENT_URL and WC_WEB_EVENT_TOKEN are required");
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("WC_WEB_EVENT_URL must be a valid URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("WC_WEB_EVENT_URL must use http or https");
  }
  return { url, token };
}

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export function databaseConfig(): DatabaseConfig {
  const host = process.env.DATABASE_HOST;
  const portRaw = process.env.DATABASE_PORT;
  const database = process.env.DATABASE_NAME;
  const user = process.env.DATABASE_APP_USERNAME;
  const password = process.env.DATABASE_APP_PASSWORD;
  if (!host || !portRaw || !database || !user || !password) {
    // @TODO remove: POC fail-closed; target is a degraded UI, not a crash.
    throw new Error(
      "DATABASE_HOST, DATABASE_PORT, DATABASE_NAME, DATABASE_APP_USERNAME and DATABASE_APP_PASSWORD are required",
    );
  }
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DATABASE_PORT must be an integer between 1 and 65535");
  }
  return { host, port, database, user, password };
}
