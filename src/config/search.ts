/** Search and recommendation settings (Revelor by Webotvůrci, local MiniSearch as the fallback). */
export const REVELOR = {
  /** Dev instance; production tenants live on their own host (override with REVELOR_API_URL). */
  defaultBaseUrl: "https://search.webotvurcidev.cz",
  /** Revelor tenant = Shoptet shop ID. */
  projectId: "656562",
  /**
   * Per-request budget; a slower answer falls back to local search. Scoped cold queries (BA1, 25 queries):
   * median 780 ms, p90 1.15 s, max 1.37 s; repeated ones come from the cache in ~1 ms. The hybrid mode asks
   * Revelor only when local found nothing, so this wait is only ever paid instead of an empty page.
   */
  timeoutMs: 1500,
  /** Public responses are CDN-cached for 30–60 s; reuse them as long in the Next data cache. */
  revalidateSeconds: 60,
  /** How long a health check result is trusted (index size, engine status). */
  healthTtlMs: 5 * 60_000,
  /** After a failure or timeout Revelor is skipped for this long (circuit breaker). */
  cooldownMs: 60_000,
} as const;

/**
 * Revelor FE (browser) key: public by design, sent as `X-API-Key` next to `X-Tenant`.
 * The only `NEXT_PUBLIC_*` secret-looking value allowed; the server key `REVELOR_API` never goes here.
 * Empty = browser integration is off and everything stays on the server/local path.
 */
export const REVELOR_FE_KEY = process.env.NEXT_PUBLIC_REVELOR_FE_KEY ?? "";

/** Browser base URL (public, same host as the server one unless overridden). */
export const REVELOR_FE_URL = process.env.NEXT_PUBLIC_REVELOR_URL || REVELOR.defaultBaseUrl;
