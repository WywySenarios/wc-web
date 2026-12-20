import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getAvailableModels,
  hasModel,
  loadModels,
  resolveDefaultModel,
  supportsReasoningEffort,
} from "@/lib/providers";

const dirs: string[] = [];

async function config(text: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wc-providers-"));
  dirs.push(dir);
  const path = join(dir, "providers.yaml");
  await writeFile(path, text, "utf8");
  return path;
}

async function missingPath(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wc-providers-"));
  dirs.push(dir);
  return join(dir, "missing.yaml");
}

async function effortConfig(text: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wc-efforts-"));
  dirs.push(dir);
  const path = join(dir, "reasoning-efforts.yaml");
  await writeFile(path, text, "utf8");
  return path;
}

function jsonFetcher(responses: Record<string, unknown>): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const body = responses[url];
    if (body === undefined) {
      return new Response("not found", { status: 404 });
    }
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
}

const twoProviders = `providers:
  - name: openai
    base_url: https://api.example.com/v1/chat/completions
    api_key: ex-key-openai
  - name: other
    base_url: https://other.example.com/v1
    api_key: ex-key-other
`;

afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("loadModels", () => {
  it("merges provider models without grouping them by endpoint", async () => {
    const path = await config(twoProviders);
    const seen: Array<{ url: string; auth: string | null }> = [];
    const fetcher = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      seen.push({
        url,
        auth: new Headers(init?.headers).get("authorization"),
      });
      const id = url.includes("other.example.com") ? "model-b" : "model-a";
      return new Response(JSON.stringify({ data: [{ id }] }), { status: 200 });
    }) as typeof fetch;

    await expect(loadModels(path, fetcher)).resolves.toEqual([
      {
        id: "openai/model-a",
        name: "model-a",
        provider: "openai",
        reasoningEfforts: [],
      },
      {
        id: "other/model-b",
        name: "model-b",
        provider: "other",
        reasoningEfforts: [],
      },
    ]);
    expect(seen).toEqual([
      {
        url: "https://api.example.com/v1/models",
        auth: "Bearer ex-key-openai",
      },
      {
        url: "https://other.example.com/v1/models",
        auth: "Bearer ex-key-other",
      },
    ]);
  });

  it("keeps duplicate model names distinct by unique provider id", async () => {
    const path = await config(twoProviders);
    const fetcher = async () =>
      new Response(JSON.stringify({ data: [{ id: "shared-model" }] }), {
        status: 200,
      });

    const models = await loadModels(path, fetcher as typeof fetch);

    expect(models).toEqual([
      {
        id: "openai/shared-model",
        name: "shared-model",
        provider: "openai",
        reasoningEfforts: [],
      },
      {
        id: "other/shared-model",
        name: "shared-model",
        provider: "other",
        reasoningEfforts: [],
      },
    ]);
    expect(new Set(models.map((model) => model.id)).size).toBe(2);
  });

  it("deduplicates repeated model ids from one provider", async () => {
    const path = await config(`providers:
  - name: openai
    base_url: https://api.example.com/v1
    api_key: ex-key
`);
    const fetcher = async () =>
      new Response(
        JSON.stringify({ data: [{ id: "model-a" }, { id: "model-a" }] }),
        { status: 200 },
      );

    const models = await loadModels(path, fetcher as typeof fetch);

    expect(models).toEqual([
      {
        id: "openai/model-a",
        name: "model-a",
        provider: "openai",
        reasoningEfforts: [],
      },
    ]);
  });

  it("does not return provider credentials", async () => {
    const path = await config(`providers:
  - name: openai
    base_url: https://api.example.com/v1
    api_key: ex-secret-key
`);
    const models = await loadModels(
      path,
      jsonFetcher({
        "https://api.example.com/v1/models": { data: [{ id: "m" }] },
      }),
    );

    expect(JSON.stringify(models)).not.toContain("ex-secret-key");
    expect(JSON.stringify(models)).not.toContain("api.example.com");
  });

  it("fails closed when a provider request fails", async () => {
    const path = await config(`providers:
  - name: openai
    base_url: https://api.example.com/v1
    api_key: ex-secret-key
`);
    const fetcher = async () => new Response("denied", { status: 401 });

    await expect(loadModels(path, fetcher as typeof fetch)).rejects.toThrow(
      "provider openai model list failed (HTTP 401)",
    );
    await expect(loadModels(path, fetcher as typeof fetch)).rejects.not.toThrow(
      "ex-secret-key",
    );
  });

  it("rejects malformed provider responses", async () => {
    const path = await config(`providers:
  - name: openai
    base_url: https://api.example.com/v1
    api_key: ex-key
`);
    const cases = [
      new Response("not json", { status: 200 }),
      new Response(JSON.stringify({ not: "a list" }), { status: 200 }),
      new Response(JSON.stringify({ data: [{}] }), { status: 200 }),
      new Response(JSON.stringify({ data: [{ id: "  " }] }), { status: 200 }),
    ];
    for (const response of cases) {
      const fetcher = async () => response;
      await expect(loadModels(path, fetcher as typeof fetch)).rejects.toThrow(
        "provider openai model list failed",
      );
    }
  });
});

describe("reasoning efforts", () => {
  const providers = `providers:
  - name: openai
    base_url: https://api.example.com/v1
    api_key: ex-key
`;

  it("parses upstream reasoning_efforts and deduplicates values", async () => {
    const path = await config(providers);
    const fetcher = jsonFetcher({
      "https://api.example.com/v1/models": {
        data: [
          {
            id: "model-a",
            reasoning_efforts: [" high ", "none", "high"],
          },
        ],
      },
    });

    await expect(loadModels(path, fetcher, null)).resolves.toEqual([
      {
        id: "openai/model-a",
        name: "model-a",
        provider: "openai",
        reasoningEfforts: ["high", "none"],
      },
    ]);
  });

  it("uses fallback config only when upstream has no reasoning_efforts", async () => {
    const path = await config(providers);
    const efforts = await effortConfig(`models:
  openai/model-a:
    - none
    - high
  openai/model-b:
    - low
    - low
  openai/missing:
    - medium
`);
    const fetcher = jsonFetcher({
      "https://api.example.com/v1/models": {
        data: [
          { id: "model-a", reasoning_efforts: ["minimal"] },
          { id: "model-b" },
          { id: "model-c" },
        ],
      },
    });

    await expect(loadModels(path, fetcher, efforts)).resolves.toEqual([
      {
        id: "openai/model-a",
        name: "model-a",
        provider: "openai",
        reasoningEfforts: ["minimal"],
      },
      {
        id: "openai/model-b",
        name: "model-b",
        provider: "openai",
        reasoningEfforts: ["low"],
      },
      {
        id: "openai/model-c",
        name: "model-c",
        provider: "openai",
        reasoningEfforts: [],
      },
    ]);
  });

  it("uses an explicit empty upstream list instead of fallback", async () => {
    const path = await config(providers);
    const efforts = await effortConfig(`models:
  openai/model-a:
    - none
`);
    const fetcher = jsonFetcher({
      "https://api.example.com/v1/models": {
        data: [{ id: "model-a", reasoning_efforts: [] }],
      },
    });

    const models = await loadModels(path, fetcher, efforts);
    expect(models[0]?.reasoningEfforts).toEqual([]);
  });

  it("rejects malformed upstream reasoning_efforts", async () => {
    const path = await config(providers);
    const cases = [
      { data: [{ id: "model-a", reasoning_efforts: "none" }] },
      { data: [{ id: "model-a", reasoning_efforts: [null] }] },
      { data: [{ id: "model-a", reasoning_efforts: ["  "] }] },
      { data: [{ id: "model-a", reasoning_efforts: ["x".repeat(33)] }] },
      { data: [{ id: "model-a", reasoning_efforts: ["none\nlow"] }] },
      {
        data: [
          {
            id: "model-a",
            reasoning_efforts: Array.from({ length: 33 }, (_, i) => `e${i}`),
          },
        ],
      },
    ];
    for (const payload of cases) {
      await expect(
        loadModels(
          path,
          jsonFetcher({ "https://api.example.com/v1/models": payload }),
          null,
        ),
      ).rejects.toThrow("provider openai model list failed");
    }
  });

  it("rejects invalid reasoning effort config", async () => {
    const path = await config(providers);
    const cases = [
      "[]\n",
      "models: []\n",
      "models: {}\nextra: true\n",
      "models:\n  ' ': [none]\n",
      "models:\n  openai/model-a: none\n",
      "models:\n  openai/model-a: ['']\n",
      'models:\n  openai/model-a: ["none\\nlow"]\n',
    ];
    for (const text of cases) {
      const efforts = await effortConfig(text);
      await expect(loadModels(path, jsonFetcher({}), efforts)).rejects.toThrow(
        "invalid providers config",
      );
    }
  });

  it("rejects a missing or oversized reasoning effort config file", async () => {
    const path = await config(providers);
    await expect(
      loadModels(path, jsonFetcher({}), await missingPath()),
    ).rejects.toThrow("invalid providers config");
    const huge = await effortConfig(
      `models:\n  openai/model-a: [none]\n${"#".repeat(256 * 1024)}`,
    );
    await expect(loadModels(path, jsonFetcher({}), huge)).rejects.toThrow(
      "invalid providers config",
    );
  });
});

describe("loadProviders validation", () => {
  it("rejects invalid provider configs", async () => {
    const cases = [
      "providers: []\n",
      "providers:\n  - name: Bad Name\n    base_url: https://x\n    api_key: k\n",
      "providers:\n  - name: a\n    base_url: https://x\n    api_key: k\n  - name: a\n    base_url: https://y\n    api_key: l\n",
      "providers:\n  - name: a\n    base_url: ftp://x\n    api_key: k\n",
      "providers:\n  - name: a\n    base_url: https://x\n    api_key: '  '\n",
      "providers:\n  - name: a\n    base_url: https://x\n    api_key: k\n    extra: y\n",
    ];
    for (const text of cases) {
      const path = await config(text);
      await expect(loadModels(path, jsonFetcher({}))).rejects.toThrow(
        "invalid providers config",
      );
    }
  });

  it("throws when the providers file is missing", async () => {
    await expect(
      loadModels(await missingPath(), jsonFetcher({})),
    ).rejects.toThrow();
  });
});

describe("getAvailableModels", () => {
  it("caches the model listing across reads", async () => {
    const path = process.env.WC_LLM_PROVIDERS;
    if (!path) throw new Error("WC_LLM_PROVIDERS is not set");
    await writeFile(
      path,
      "providers:\n  - name: openai\n    base_url: https://api.example.com/v1\n    api_key: ex-key\n",
      "utf8",
    );
    const calls: string[] = [];
    vi.stubGlobal("fetch", (async (input: string | URL | Request) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      calls.push(url);
      return new Response(JSON.stringify({ data: [{ id: "model-a" }] }), {
        status: 200,
      });
    }) as typeof fetch);

    try {
      const first = await getAvailableModels();
      const second = await getAvailableModels();

      expect(first.value.map((model) => model.id)).toEqual(["openai/model-a"]);
      expect(second.value).toBe(first.value);
      expect(second.stale).toBe(false);
      expect(calls).toEqual(["https://api.example.com/v1/models"]);
    } finally {
      vi.unstubAllGlobals();
      await rm(path, { force: true });
    }
  });
});

describe("hasModel", () => {
  it("matches by unique id, not display name", () => {
    const models = [
      {
        id: "openai/shared",
        name: "shared",
        provider: "openai",
        reasoningEfforts: [],
      },
      {
        id: "other/shared",
        name: "shared",
        provider: "other",
        reasoningEfforts: [],
      },
    ];
    expect(hasModel(models, "openai/shared")).toBe(true);
    expect(hasModel(models, "other/shared")).toBe(true);
    expect(hasModel(models, "shared")).toBe(false);
  });
});

describe("supportsReasoningEffort", () => {
  it("accepts only efforts offered by the selected model", () => {
    const models = [
      {
        id: "openai/model-a",
        name: "model-a",
        provider: "openai",
        reasoningEfforts: ["none", "high"],
      },
    ];
    expect(supportsReasoningEffort(models, "openai/model-a", "high")).toBe(
      true,
    );
    expect(supportsReasoningEffort(models, "openai/model-a", "low")).toBe(
      false,
    );
    expect(supportsReasoningEffort(models, "openai/missing", "high")).toBe(
      false,
    );
  });
});

describe("resolveDefaultModel", () => {
  const models = [
    {
      id: "openai/model-a",
      name: "model-a",
      provider: "openai",
      reasoningEfforts: [],
    },
    {
      id: "other/model-b",
      name: "model-b",
      provider: "other",
      reasoningEfforts: [],
    },
  ];

  it("returns the configured default when offered", () => {
    expect(resolveDefaultModel(models, "openai/model-a")).toBe(
      "openai/model-a",
    );
  });

  it("returns null when the configured default is not offered", () => {
    expect(resolveDefaultModel(models, "openai/missing")).toBeNull();
    expect(resolveDefaultModel(models, "model-a")).toBeNull();
  });

  it("returns null when no default is configured", () => {
    expect(resolveDefaultModel(models, undefined)).toBeNull();
    expect(resolveDefaultModel(models, null)).toBeNull();
    expect(resolveDefaultModel(models, "  ")).toBeNull();
  });
});
