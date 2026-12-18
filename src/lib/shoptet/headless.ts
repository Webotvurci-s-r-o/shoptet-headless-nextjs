import "server-only";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { print } from "graphql";
import type { DocumentNode } from "graphql";
import { DEFAULT_LOCALE, currencyOf, isLocale } from "@/i18n/locale";
import { getEnv } from "../env";
import { beginHoodCall } from "../hood/collect";
import { ShoptetApiError, capRetryAfter, parseRetryAfter, sleep } from "./errors";
import { uncachedPost } from "./uncached-post";
import { cachedCall } from "./query-cache";

export { ShoptetApiError } from "./errors";

export interface HeadlessOptions {
  lang?: string;
  currency?: string;
  tags?: string[];
  revalidate?: number | false;
}

interface GraphQLErrorItem {
  message: string;
  extensions?: { code?: string; requestId?: string };
}

interface CostExtension {
  queryCost?: number;
  budget?: { remaining?: number };
}

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: GraphQLErrorItem[];
  extensions?: { cost?: CostExtension };
}

const REFRESH_MARGIN_MS = 60_000;
const MAX_RETRIES = 2;
const BACKOFF_MS = 300;
/** One HTTP attempt (headers and body). */
export const REQUEST_TIMEOUT_MS = 10_000;
/** Longest Retry-After we wait for; a visitor is not kept waiting longer. */
export const MAX_RETRY_AFTER_MS = 5_000;
/** Whole send() including retries and the token refresh. */
export const TOTAL_BUDGET_MS = 25_000;

interface CachedToken {
  token: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;
let pendingExchange: Promise<CachedToken> | null = null;

/** Test helper: forget the cached access token. */
export function resetHeadlessState(): void {
  cachedToken = null;
  pendingExchange = null;
}

/** `exp` claim of a JWT in ms, or null when the token is not a readable JWT. */
export function jwtExpiry(token: string): number | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

async function exchangeToken(): Promise<CachedToken> {
  const env = getEnv();
  // Never through Next's fetch: a cached exchange returns expired tokens (see uncached-post.ts).
  // No Origin header on purpose: the exchange answers 403 when it is present.
  const res = await uncachedPost(`${env.shopUrl}/action/HeadlessApi/token/`, {
    Authorization: `Bearer ${env.headlessMerchantToken}`,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new ShoptetApiError(`Access token exchange failed (HTTP ${res.status})`, {
      code: "TOKEN_EXCHANGE_FAILED",
      status: res.status,
    });
  }
  let body: { access_token?: string; expires_in?: number };
  try {
    body = JSON.parse(res.body) as typeof body;
  } catch {
    body = {};
  }
  if (!body.access_token) {
    throw new ShoptetApiError("Token exchange returned no access_token", {
      code: "TOKEN_EXCHANGE_FAILED",
      status: res.status,
    });
  }
  const now = Date.now();
  // Trust the token's own `exp` over `expires_in` (which is relative to whenever the answer was made).
  const expiresAt = Math.min(now + (body.expires_in ?? 900) * 1000, jwtExpiry(body.access_token) ?? Infinity);
  if (expiresAt <= now) {
    throw new ShoptetApiError("Token exchange returned an expired access token", {
      code: "TOKEN_EXPIRED",
      status: res.status,
    });
  }
  return { token: body.access_token, expiresAt };
}

/** `rejected`: a token the API just answered 401 to; a different cached token is still fine. */
function getAccessToken(rejected?: string): Promise<string> {
  if (
    cachedToken &&
    cachedToken.token !== rejected &&
    cachedToken.expiresAt - REFRESH_MARGIN_MS > Date.now()
  ) {
    return Promise.resolve(cachedToken.token);
  }
  if (!pendingExchange) {
    const attempt = exchangeToken()
      .then((t) => {
        cachedToken = t;
        return t;
      })
      .finally(() => {
        if (pendingExchange === attempt) pendingExchange = null;
      });
    pendingExchange = attempt;
  }
  return pendingExchange.then((t) => t.token);
}

function operationName(doc: DocumentNode): string {
  for (const def of doc.definitions) {
    if (def.kind === "OperationDefinition") return def.name?.value ?? "anonymous";
  }
  return "anonymous";
}

/**
 * A language without a currency gets the currency of its locale (en → EUR, decision 2026-12-12), and tagged
 * entries of a non-default language get `locale:<lang>-<cur>`. Czech (no headers) is left untouched.
 */
export function withLocale(opts: HeadlessOptions): HeadlessOptions {
  if (!opts.lang || !isLocale(opts.lang) || opts.lang === DEFAULT_LOCALE) return opts;
  const currency = opts.currency ?? currencyOf(opts.lang);
  const tags = opts.tags?.length ? [...opts.tags, `locale:${opts.lang}-${currency}`] : opts.tags;
  return { ...opts, currency, tags };
}

export async function headlessQuery<TResult, TVars extends Record<string, unknown>>(
  doc: TypedDocumentNode<TResult, TVars>,
  vars: TVars,
  rawOpts: HeadlessOptions = {},
): Promise<TResult> {
  const opts = withLocale(rawOpts);
  const body = JSON.stringify({ query: print(doc), variables: vars });
  const name = operationName(doc);
  const cacheable = (opts.tags?.length ?? 0) > 0 || (opts.revalidate !== undefined && opts.revalidate !== 0);
  // "Pod kapotou" log: operation name and numbers only (never variables, ids or tokens).
  const end = beginHoodCall();
  const call = { name, kind: "headless" as const, tags: opts.tags, revalidate: cacheable ? (opts.revalidate ?? false) : null, cacheable };
  const timing: Timing = { ms: 0, cost: undefined, fetched: false };
  const started = Date.now();
  try {
    let genCost: number | undefined;
    const data = cacheable
      ? // Cache key = query + variables + language + currency, never the access token: the token
        // rotates every 15 min and used to be part of the fetch cache key (Authorization header),
        // so every rotation refetched the whole catalog. The fetch inside stays out of the fetch cache.
        await cachedCall(
          async () => {
            const data = await send<TResult>(name, body, opts, { cache: "no-store" }, timing);
            return { data, cost: timing.cost?.queryCost ?? null, at: Date.now() };
          },
          ["headless", name, body, opts.lang ?? "", opts.currency ?? ""],
          { tags: opts.tags, revalidate: opts.revalidate },
        ).then((entry) => {
          // Entries written before the envelope existed hold the bare data: no cost known.
          const wrapped = typeof entry === "object" && entry !== null && "at" in entry && "cost" in entry;
          genCost = wrapped ? (entry.cost ?? undefined) : undefined;
          return wrapped ? entry.data : (entry as unknown as TResult);
        })
      : await send<TResult>(name, body, opts, {}, timing);
    // A cache hit never reaches send(): the cost is the one stored at generation time, time is the cache read.
    end({
      ...call,
      ms: timing.fetched ? timing.ms : Date.now() - started,
      cost: timing.cost?.queryCost ?? genCost,
      remaining: timing.cost?.budget?.remaining,
      hit: cacheable ? !timing.fetched : undefined,
    });
    return data;
  } catch (err) {
    end({ ...call, ms: Date.now() - started, error: true });
    throw err;
  }
}

interface Timing {
  ms: number;
  cost: CostExtension | undefined;
  fetched: boolean;
}

async function send<TResult>(
  name: string,
  body: string,
  opts: HeadlessOptions,
  cacheInit: RequestInit,
  timing: Timing,
): Promise<TResult> {
  const env = getEnv();
  timing.fetched = true;
  let refreshed = false;
  let retries = 0;
  let rejected: string | undefined;
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const budgetLeft = () => deadline - Date.now();
  const outOfTime = () => new ShoptetApiError(`${name} out of time budget`, { code: "TIMEOUT" });
  const wait = async (ms: number) => {
    if (ms >= budgetLeft()) throw outOfTime();
    await sleep(ms);
  };

  for (;;) {
    if (budgetLeft() <= 0) throw outOfTime();
    const token = await getAccessToken(rejected);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    if (opts.lang) headers["X-Language"] = opts.lang;
    if (opts.currency) headers["X-Currency"] = opts.currency;

    const started = Date.now();
    const signal = AbortSignal.timeout(Math.max(1, Math.min(REQUEST_TIMEOUT_MS, budgetLeft())));
    let res: Response;
    try {
      res = await fetch(`${env.shopUrl}/api/storefront`, {
        method: "POST",
        headers,
        body,
        signal,
        ...cacheInit,
      });
    } catch (err) {
      if (signal.aborted) throw new ShoptetApiError(`${name} timed out`, { code: "TIMEOUT" });
      throw err;
    }
    const requestId = res.headers.get("x-request-id");
    timing.ms = Date.now() - started;

    if (res.status === 401 && !refreshed) {
      refreshed = true;
      rejected = token;
      continue;
    }

    if ((res.status === 429 || res.status === 503) && retries < MAX_RETRIES) {
      retries++;
      await wait(capRetryAfter(parseRetryAfter(res.headers.get("retry-after")), MAX_RETRY_AFTER_MS) ?? BACKOFF_MS * 2 ** (retries - 1));
      continue;
    }

    if (!res.ok) {
      throw new ShoptetApiError(`${name} failed with HTTP ${res.status}`, {
        code: `HTTP_${res.status}`,
        requestId,
        status: res.status,
      });
    }

    let json: GraphQLResponse<TResult>;
    try {
      json = (await res.json()) as GraphQLResponse<TResult>;
    } catch (err) {
      if (signal.aborted) throw new ShoptetApiError(`${name} timed out`, { code: "TIMEOUT", requestId });
      throw err;
    }
    timing.ms = Date.now() - started;

    if (json.errors?.length) {
      const first = json.errors[0]!;
      const code = first.extensions?.code ?? "GRAPHQL_ERROR";
      if (code === "UNAVAILABLE" && retries < MAX_RETRIES) {
        retries++;
        await wait(BACKOFF_MS * 2 ** (retries - 1));
        continue;
      }
      throw new ShoptetApiError(`${name} failed: ${code}`, {
        code,
        requestId: first.extensions?.requestId ?? requestId,
        status: res.status,
      });
    }

    if (json.data == null) {
      throw new ShoptetApiError(`${name} returned no data`, {
        code: "NO_DATA",
        requestId,
        status: res.status,
      });
    }

    const cost = json.extensions?.cost;
    if (process.env.NODE_ENV === "development") {
      console.log(
        `[headless] ${name} cost=${cost?.queryCost ?? "?"} remaining=${cost?.budget?.remaining ?? "?"} ${timing.ms}ms`,
      );
    }
    timing.cost = cost;
    return json.data;
  }
}
