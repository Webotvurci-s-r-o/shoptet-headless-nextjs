import "server-only";
import { getEnv } from "../env";
import { beginHoodCall } from "../hood/collect";
import { restOperationName } from "../hood/payload";
import { ShoptetApiError, capRetryAfter, parseRetryAfter, sleep } from "./errors";

const BASE_URL = "https://api.myshoptet.com";
const MAX_CONCURRENT = 3;
// Build workers are separate processes, so the in-process limit is not enough: on 429 back off
// (Retry-After, at least exponential) with jitter so the processes do not retry in lockstep.
const MAX_RATE_LIMIT_RETRIES = 8;
const MAX_BACKOFF_MS = 30_000;
/** Single HTTP attempt, headers and body. */
export const REST_TIMEOUT_MS = 20_000;
/** Whole call: queue wait, attempts and 429 waits (build workers need minutes under rate limit, requests less). */
export const REST_TOTAL_BUDGET_MS = 180_000;
/** Callers waiting for one of the 3 slots; more than this fails fast instead of piling up. */
export const MAX_QUEUE = 200;

/** Delay before retry number `attempt` (0-based); `random` is injectable for tests. Retry-After is capped. */
export function retryDelay(attempt: number, retryAfterMs: number | null, random: () => number = Math.random): number {
  const backoff = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt);
  return Math.max(capRetryAfter(retryAfterMs, MAX_BACKOFF_MS) ?? 0, backoff) + Math.floor(random() * 1000);
}

let active = 0;
const waiting: Array<() => void> = [];

async function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active++;
    return;
  }
  if (waiting.length >= MAX_QUEUE) {
    throw new ShoptetApiError("REST queue is full", { code: "QUEUE_FULL", status: 503 });
  }
  // The slot is handed over directly by release(), so `active` stays unchanged.
  await new Promise<void>((resolve) => waiting.push(resolve));
}

function release(): void {
  const next = waiting.shift();
  if (next) next();
  else active--;
}

export function restGet<T>(path: string): Promise<T> {
  return restRequest<T>("GET", path);
}

/** JSON write (e.g. adding an e-mail to a mailing list). Same slots and 429 handling as reads. */
export function restPost<T>(path: string, body: unknown): Promise<T> {
  return restRequest<T>("POST", path, body);
}

async function restRequest<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  // "Pod kapotou" log: path template only (ids and query string stripped); time includes the 429 waits.
  const end = beginHoodCall();
  const call = { name: restOperationName(method, path), kind: "rest" as const, cacheable: false };
  const started = Date.now();
  try {
    const out = await restSend<T>(method, path, body);
    end({ ...call, ms: Date.now() - started });
    return out;
  } catch (err) {
    end({ ...call, ms: Date.now() - started, error: true });
    throw err;
  }
}

async function restSend<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const env = getEnv();
  const deadline = Date.now() + REST_TOTAL_BUDGET_MS;
  const timeout = () => new ShoptetApiError(`REST ${method} timed out`, { code: "TIMEOUT" });
  await acquire();
  try {
    for (let attempt = 0; ; attempt++) {
      const left = deadline - Date.now();
      if (left <= 0) throw timeout();
      const signal = AbortSignal.timeout(Math.min(REST_TIMEOUT_MS, left));
      try {
        const res = await fetch(`${BASE_URL}${path}`, {
          method,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          headers: {
            "Shoptet-Private-API-Token": env.privateApiToken,
            "Content-Type": "application/vnd.shoptet.v1.0",
          },
          cache: "no-store",
          signal,
        });
        if (res.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
          const delay = retryDelay(attempt, parseRetryAfter(res.headers.get("retry-after")));
          if (delay >= deadline - Date.now()) throw timeout();
          await sleep(delay);
          continue;
        }
        if (!res.ok) {
          throw new ShoptetApiError(`REST ${method} failed with HTTP ${res.status}`, {
            code: `HTTP_${res.status}`,
            status: res.status,
          });
        }
        return (await res.json()) as T;
      } catch (err) {
        if (signal.aborted && !(err instanceof ShoptetApiError)) throw timeout();
        throw err;
      }
    }
  } finally {
    release();
  }
}
