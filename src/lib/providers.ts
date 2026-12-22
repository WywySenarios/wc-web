import { readFile } from "node:fs/promises";

import {
  WC_DEFAULT_MODEL,
  WC_LLM_PROVIDERS,
  WC_REASONING_EFFORTS_CONFIG,
} from "astro:env/server";
import { parse } from "yaml";

import { type CacheRead, TtlCache } from "@/lib/cache";
import {
  ConfigError,
  ProviderError,
  type ProviderFailureKind,
} from "@/lib/errors";
import { MAX_MODEL_LENGTH } from "@/lib/message";

export interface ProviderConfig {
  name: string;
  baseUrl: string;
  apiKey: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  reasoningEfforts: string[];
}

const PROVIDER_NAME_RE = /^[a-z0-9](?:[a-z0-9.-]{0,61}[a-z0-9])?$/;
const MAX_PROVIDERS = 32;
const MAX_CONFIG_BYTES = 256 * 1024;
const MAX_MODELS_BYTES = 4 * 1024 * 1024;
const MAX_BASE_URL_LENGTH = 2048;
const MAX_API_KEY_LENGTH = 8192;
const MAX_REASONING_EFFORTS = 32;
const MAX_REASONING_EFFORT_LENGTH = 32;
const MAX_EFFORT_MODELS = 1024;
const MAX_REASONING_EFFORTS_BYTES = 256 * 1024;
const MODELS_TIMEOUT_MS = 5_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function invalidConfig(detail: string): ConfigError {
  return new ConfigError(`invalid providers config: ${detail}`);
}

function isTimeoutError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === "TimeoutError" || err.name === "AbortError")
  );
}

function normalizeBaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/, "");
}

function validateBaseUrl(raw: string): string {
  const value = normalizeBaseUrl(raw);
  if (value === "" || value.length > MAX_BASE_URL_LENGTH) {
    throw invalidConfig("base_url must be a bounded non-empty URL");
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw invalidConfig("base_url must be an absolute http(s) URL");
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    !parsed.hostname ||
    parsed.username !== "" ||
    parsed.password !== ""
  ) {
    throw invalidConfig("base_url must be an absolute http(s) URL");
  }
  return value;
}

export async function loadProviders(
  path = WC_LLM_PROVIDERS,
): Promise<ProviderConfig[]> {
  const text = await readFile(path, "utf8");
  if (Buffer.byteLength(text) > MAX_CONFIG_BYTES) {
    throw invalidConfig("file is too large");
  }
  let raw: unknown;
  try {
    raw = parse(text);
  } catch {
    throw invalidConfig("file is not valid YAML");
  }
  if (
    !isRecord(raw) ||
    Object.keys(raw).length !== 1 ||
    !Array.isArray(raw.providers) ||
    raw.providers.length === 0 ||
    raw.providers.length > MAX_PROVIDERS
  ) {
    throw invalidConfig("providers must be a non-empty bounded list");
  }

  const seen = new Set<string>();
  const providers: ProviderConfig[] = [];
  for (const [index, rawEntry] of raw.providers.entries()) {
    if (!isRecord(rawEntry)) {
      throw invalidConfig(`provider ${index} must be an object`);
    }
    const keys = Object.keys(rawEntry);
    if (
      keys.length !== 3 ||
      !keys.includes("name") ||
      !keys.includes("base_url") ||
      !keys.includes("api_key")
    ) {
      throw invalidConfig(
        `provider ${index} must have exactly name, base_url, api_key`,
      );
    }
    const { name, base_url: baseUrl, api_key: apiKey } = rawEntry;
    if (typeof name !== "string" || !PROVIDER_NAME_RE.test(name.trim())) {
      throw invalidConfig(`provider ${index} has an invalid name`);
    }
    if (typeof baseUrl !== "string") {
      throw invalidConfig(`provider ${index} base_url must be a string`);
    }
    if (typeof apiKey !== "string") {
      throw invalidConfig(`provider ${index} api_key must be a string`);
    }
    const trimmedName = name.trim();
    if (seen.has(trimmedName)) {
      throw invalidConfig(`duplicate provider name: ${trimmedName}`);
    }
    const trimmedKey = apiKey.trim();
    if (trimmedKey === "" || trimmedKey.length > MAX_API_KEY_LENGTH) {
      throw invalidConfig(`provider ${trimmedName} has an invalid api_key`);
    }
    seen.add(trimmedName);
    providers.push({
      name: trimmedName,
      baseUrl: validateBaseUrl(baseUrl),
      apiKey: trimmedKey,
    });
  }
  return providers;
}

function parseReasoningEfforts(raw: unknown, context: string): string[] {
  if (!Array.isArray(raw) || raw.length > MAX_REASONING_EFFORTS) {
    throw new Error(`${context}: invalid reasoning_efforts list`);
  }
  const seen = new Set<string>();
  const efforts: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") {
      throw new Error(`${context}: invalid reasoning_efforts list`);
    }
    const value = item.trim();
    if (
      value === "" ||
      value.length > MAX_REASONING_EFFORT_LENGTH ||
      /\s/.test(value)
    ) {
      throw new Error(`${context}: invalid reasoning_efforts value`);
    }
    if (seen.has(value)) continue;
    seen.add(value);
    efforts.push(value);
  }
  return efforts;
}

async function loadReasoningEffortsConfig(
  path: string | null | undefined,
): Promise<Map<string, string[]>> {
  const effortsByModel = new Map<string, string[]>();
  if (path == null || path.trim() === "") return effortsByModel;
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    throw invalidConfig("reasoning efforts file is unreadable");
  }
  if (Buffer.byteLength(text) > MAX_REASONING_EFFORTS_BYTES) {
    throw invalidConfig("reasoning efforts file is too large");
  }
  let raw: unknown;
  try {
    raw = parse(text);
  } catch {
    throw invalidConfig("reasoning efforts file is not valid YAML");
  }
  if (
    !isRecord(raw) ||
    Object.keys(raw).length !== 1 ||
    !isRecord(raw.models)
  ) {
    throw invalidConfig("reasoning efforts config must contain only models");
  }
  const entries = Object.entries(raw.models);
  if (entries.length > MAX_EFFORT_MODELS) {
    throw invalidConfig("too many reasoning effort model entries");
  }
  for (const [rawId, rawEfforts] of entries) {
    const id = rawId.trim();
    if (id === "" || id.length > MAX_MODEL_LENGTH || id !== rawId) {
      throw invalidConfig("invalid reasoning effort model id");
    }
    const efforts = parseReasoningEfforts(
      rawEfforts,
      "invalid providers config: reasoning efforts",
    );
    effortsByModel.set(id, efforts);
  }
  return effortsByModel;
}

async function fetchProviderModels(
  provider: ProviderConfig,
  fetchImpl: typeof fetch,
  effortFallback: ReadonlyMap<string, string[]>,
): Promise<ModelInfo[]> {
  let response: Response;
  try {
    response = await fetchImpl(`${provider.baseUrl}/models`, {
      method: "GET",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${provider.apiKey}`,
      },
      signal: AbortSignal.timeout(MODELS_TIMEOUT_MS),
    });
  } catch (err) {
    throw new ProviderError(
      provider.name,
      isTimeoutError(err) ? "timeout" : "network",
      undefined,
      { cause: err },
    );
  }
  if (!response.ok) {
    const kind: ProviderFailureKind =
      response.status === 401 || response.status === 403
        ? "auth"
        : response.status === 429
          ? "rate_limit"
          : "upstream";
    throw new ProviderError(provider.name, kind, response.status);
  }
  let text: string;
  try {
    text = await response.text();
  } catch (err) {
    throw new ProviderError(provider.name, "network", undefined, {
      cause: err,
    });
  }
  if (Buffer.byteLength(text) > MAX_MODELS_BYTES) {
    throw new ProviderError(provider.name, "invalid_response");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch (err) {
    throw new ProviderError(provider.name, "invalid_response", undefined, {
      cause: err,
    });
  }
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    throw new ProviderError(provider.name, "invalid_response");
  }

  const seen = new Set<string>();
  const models: ModelInfo[] = [];
  for (const item of payload.data) {
    if (!isRecord(item) || typeof item.id !== "string") {
      throw new ProviderError(provider.name, "invalid_response");
    }
    const name = item.id.trim();
    const maxNameLength = MAX_MODEL_LENGTH - provider.name.length - 1;
    if (name === "" || name.length > maxNameLength) {
      throw new ProviderError(provider.name, "invalid_response");
    }
    if (seen.has(name)) continue;
    seen.add(name);
    const id = `${provider.name}/${name}`;
    const reasoningEfforts = Object.prototype.hasOwnProperty.call(
      item,
      "reasoning_efforts",
    )
      ? parseReasoningEfforts(
          item.reasoning_efforts,
          `provider ${provider.name} model list failed`,
        )
      : (effortFallback.get(id) ?? []);
    models.push({
      id,
      name,
      provider: provider.name,
      reasoningEfforts,
    });
  }
  return models;
}

/**
 * Fetch the live model list from every configured provider without caching.
 */
export async function loadModels(
  path = WC_LLM_PROVIDERS,
  fetchImpl: typeof fetch = fetch,
  reasoningEffortsPath: string | null | undefined = WC_REASONING_EFFORTS_CONFIG,
): Promise<ModelInfo[]> {
  const [providers, effortFallback] = await Promise.all([
    loadProviders(path),
    loadReasoningEffortsConfig(reasoningEffortsPath),
  ]);
  const lists = await Promise.all(
    providers.map((provider) =>
      fetchProviderModels(provider, fetchImpl, effortFallback),
    ),
  );
  return lists.flat();
}

const modelsCache = new TtlCache<ModelInfo[]>(() => loadModels(), {
  label: "models",
});

/**
 * Return the cached model list; stale entries are served immediately and the
 * caller decides when to revalidate.
 */
export function getAvailableModels(): Promise<CacheRead<ModelInfo[]>> {
  return modelsCache.read();
}

/** Recompute the cached model list in the background (single-flight). */
export function refreshModels(): Promise<void> {
  return modelsCache.revalidate();
}

/** Cached model list for validation callers that do not distinguish stale. */
export async function listModels(): Promise<ModelInfo[]> {
  return (await getAvailableModels()).value;
}

export function hasModel(models: ModelInfo[], id: string): boolean {
  return models.some((model) => model.id === id);
}

export function supportsReasoningEffort(
  models: ModelInfo[],
  modelId: string,
  effort: string,
): boolean {
  const model = models.find((candidate) => candidate.id === modelId);
  return model?.reasoningEfforts.includes(effort) ?? false;
}

/** Resolve the configured default only if that model is currently offered. */
export function resolveDefaultModel(
  models: ModelInfo[],
  configured: string | null | undefined = WC_DEFAULT_MODEL,
): string | null {
  const id = (configured ?? "").trim();
  return id !== "" && hasModel(models, id) ? id : null;
}
