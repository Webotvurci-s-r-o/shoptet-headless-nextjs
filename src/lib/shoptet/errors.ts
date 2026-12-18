export class ShoptetApiError extends Error {
  readonly code: string;
  readonly requestId: string | null;
  readonly status: number | null;

  constructor(
    message: string,
    opts: { code: string; requestId?: string | null; status?: number | null },
  ) {
    super(message);
    this.name = "ShoptetApiError";
    this.code = opts.code;
    this.requestId = opts.requestId ?? null;
    this.status = opts.status ?? null;
  }
}

/** Log-safe summary of an error: class, code, status and requestId, never the supplier's message text. */
export function describeError(err: unknown): string {
  if (err instanceof ShoptetApiError) {
    return `${err.name} code=${err.code} status=${err.status ?? "-"} requestId=${err.requestId ?? "-"}`;
  }
  return err instanceof Error ? err.name : "unknown error";
}

/** Upper bound for a Retry-After wait; null stays null. */
export function capRetryAfter(ms: number | null, maxMs: number): number | null {
  return ms === null ? null : Math.min(ms, maxMs);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Retry-After in seconds (or HTTP date) to milliseconds; null when absent or unparsable. */
export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}
