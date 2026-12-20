import { afterEach, describe, expect, it, vi } from "vitest";

import { TTL_MS, TtlCache } from "@/lib/cache";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TtlCache", () => {
  it("awaits a cold load once and serves the cached value within the ttl", async () => {
    let now = 1_000;
    const load = vi.fn(async () => ({ items: [1] }));
    const cache = new TtlCache(load, { now: () => now });

    const first = await cache.read();
    expect(first).toEqual({ value: { items: [1] }, stale: false });

    now += TTL_MS - 1;
    const second = await cache.read();
    expect(second.value).toBe(first.value);
    expect(second.stale).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("marks an entry stale at the ttl boundary without reloading on read", async () => {
    let now = 1_000;
    const load = vi.fn(async () => "v1");
    const cache = new TtlCache(load, { now: () => now });

    await cache.read();
    now += TTL_MS;
    const stale = await cache.read();

    expect(stale).toEqual({ value: "v1", stale: true });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("revalidate replaces the entry and resets the ttl", async () => {
    let now = 1_000;
    let count = 0;
    const load = vi.fn(async () => {
      count += 1;
      return `v${count}`;
    });
    const cache = new TtlCache(load, { now: () => now });

    await cache.read();
    now += TTL_MS;
    await cache.revalidate();

    expect(load).toHaveBeenCalledTimes(2);
    expect(await cache.read()).toEqual({ value: "v2", stale: false });
  });

  it("shares one in-flight revalidate across concurrent callers", async () => {
    let resolveLoad!: (value: string) => void;
    const load = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const cache = new TtlCache(load);

    const first = cache.revalidate();
    const second = cache.revalidate();
    expect(load).toHaveBeenCalledTimes(1);

    resolveLoad("loaded");
    await Promise.all([first, second]);
    expect(await cache.read()).toEqual({ value: "loaded", stale: false });
  });

  it("shares one in-flight cold load across concurrent reads", async () => {
    let resolveLoad!: (value: string) => void;
    const load = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const cache = new TtlCache(load);

    const first = cache.read();
    const second = cache.read();
    expect(load).toHaveBeenCalledTimes(1);

    resolveLoad("loaded");
    const [a, b] = await Promise.all([first, second]);
    expect(a).toEqual({ value: "loaded", stale: false });
    expect(b.value).toBe(a.value);
  });

  it("keeps the stale entry when a revalidate fails and retries later", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let now = 100;
    let attempt = 0;
    const load = vi.fn(async () => {
      attempt += 1;
      if (attempt === 2) throw new Error("provider x model list failed");
      return `v${attempt}`;
    });
    const cache = new TtlCache(load, { ttlMs: 10, now: () => now });

    expect((await cache.read()).value).toBe("v1");
    now += 10;

    await cache.revalidate();
    expect(await cache.read()).toEqual({ value: "v1", stale: true });
    expect(warn).toHaveBeenCalledWith(
      "listing refresh failed: provider x model list failed",
    );

    await cache.revalidate();
    expect(await cache.read()).toEqual({ value: "v3", stale: false });
  });

  it("does not cache a failed cold load", async () => {
    let attempt = 0;
    const load = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("cold fail");
      return "ok";
    });
    const cache = new TtlCache(load, { now: () => 0 });

    await expect(cache.read()).rejects.toThrow("cold fail");
    await expect(cache.read()).resolves.toEqual({ value: "ok", stale: false });
    expect(load).toHaveBeenCalledTimes(2);
  });
});
