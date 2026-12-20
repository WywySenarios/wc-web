import { messageOf } from "@/lib/errors";

/** Cache lifetime for the availability listings. */
export const TTL_MS = 24 * 60 * 60 * 1000;

export interface CacheRead<T> {
  value: T;
  stale: boolean;
}

export interface TtlCacheOptions {
  ttlMs?: number;
  now?: () => number;
  label?: string;
}

/**
 * Lazy stale-while-revalidate cache. No timers: staleness is computed from the
 * time difference when a request reads the cache, and revalidate() recomputes
 * on demand. Concurrent loads share one in-flight promise.
 */
export class TtlCache<T> {
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly label: string;
  private entry: { value: T; fetchedAt: number } | null = null;
  private inFlight: Promise<T> | null = null;

  constructor(
    private readonly load: () => Promise<T>,
    options: TtlCacheOptions = {},
  ) {
    this.ttlMs = options.ttlMs ?? TTL_MS;
    this.now = options.now ?? Date.now;
    this.label = options.label ?? "listing";
  }

  private start(): Promise<T> {
    if (this.inFlight) return this.inFlight;
    const loaded = (async () => {
      const value = await this.load();
      this.entry = { value, fetchedAt: this.now() };
      return value;
    })();
    const tracked = loaded.finally(() => {
      if (this.inFlight === tracked) this.inFlight = null;
    });
    this.inFlight = tracked;
    return tracked;
  }

  /**
   * Return the cached value. A cold cache awaits its first load; a warm cache
   * returns immediately with a staleness flag and never awaits a refresh.
   */
  async read(): Promise<CacheRead<T>> {
    if (this.entry) {
      return {
        value: this.entry.value,
        stale: this.now() - this.entry.fetchedAt >= this.ttlMs,
      };
    }
    const value = await this.start();
    return { value, stale: false };
  }

  /**
   * Recompute in the background. A failed load keeps the previous entry so
   * the next stale read retries without serving a broken response.
   */
  async revalidate(): Promise<void> {
    try {
      await this.start();
    } catch (err) {
      console.warn(`${this.label} refresh failed: ${messageOf(err)}`);
    }
  }
}
