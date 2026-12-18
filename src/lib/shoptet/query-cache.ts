import "server-only";
import { unstable_cache } from "next/cache";

export interface CacheOptions {
  tags?: string[];
  revalidate?: number | false;
}

/**
 * Data-cache wrapper for API results, keyed only by what the caller passes in `keyParts`.
 * Separate module so unit tests can replace it (unstable_cache needs a running Next server).
 */
export interface CachedEntry<T> {
  data: T;
  /** Query cost in points at generation time (null when unknown). */
  cost: number | null;
  /** Generation time, epoch ms. */
  at: number;
}

/** Headless queries cache a `CachedEntry` so a cache hit can still show what the query cost. */
export function cachedCall<T>(fn: () => Promise<T>, keyParts: string[], opts: CacheOptions): Promise<T> {
  return unstable_cache(fn, keyParts, { tags: opts.tags, revalidate: opts.revalidate })();
}
