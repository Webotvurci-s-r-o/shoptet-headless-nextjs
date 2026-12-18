/**
 * In-memory rate limiting for the public demo (SEC-2). One `next start` process behind a Cloudflare Tunnel
 * (server bound to localhost), so a per-process map is enough and `CF-Connecting-IP` can be trusted.
 * Pure and edge-safe: no timers; cleanup runs lazily on writes. The map has a hard size cap; when it is full,
 * new keys share one overflow bucket instead of evicting (and so resetting) live counters.
 */

export interface WindowLimiterOptions {
  /** Max hits per window. */
  limit: number;
  windowMs: number;
  /** After the limit is reached, the key stays blocked this long (default: until the window ends). */
  blockMs?: number;
  /** Hard cap of tracked keys (memory flood guard). */
  maxKeys?: number;
  now?: () => number;
}

interface Entry {
  count: number;
  windowStart: number;
  blockedUntil: number;
}

export interface LimitState {
  allowed: boolean;
  /** Seconds until the key may try again (0 when allowed). */
  retryAfter: number;
}

/** Shared bucket for new keys while the map is full (SEC-5A): a flood of fresh IPs never resets anyone's counter. */
export const OVERFLOW_KEY = "\u0000overflow";
/** A full map is swept for expired keys at most this often (a sweep walks the whole map). */
const FULL_SWEEP_MS = 1_000;

/** Fixed-window counter with an optional block period and weighted hits. */
export class WindowLimiter {
  private readonly entries = new Map<string, Entry>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly blockMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;
  private lastSweep = 0;
  private lastFullSweep = -Infinity;

  constructor({ limit, windowMs, blockMs, maxKeys = 10_000, now = Date.now }: WindowLimiterOptions) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.blockMs = blockMs ?? 0;
    this.maxKeys = maxKeys;
    this.now = now;
  }

  get size(): number {
    return this.entries.size;
  }

  private live(key: string, t: number): Entry | undefined {
    const e = this.entries.get(key);
    if (!e) return undefined;
    if (e.blockedUntil > t) return e;
    if (t - e.windowStart >= this.windowMs) {
      this.entries.delete(key);
      return undefined;
    }
    return e;
  }

  /** Key that holds the counter: the key itself, or the shared overflow bucket when the map is full. */
  private slot(key: string, t: number): string {
    if (this.live(key, t) || this.entries.size < this.maxKeys) return key;
    if (t - this.lastFullSweep >= FULL_SWEEP_MS) {
      this.lastFullSweep = t;
      this.sweep(t, true);
    }
    return this.entries.size < this.maxKeys ? key : OVERFLOW_KEY;
  }

  private stateOf(e: Entry | undefined, t: number): LimitState {
    if (!e) return { allowed: true, retryAfter: 0 };
    if (e.blockedUntil > t) return { allowed: false, retryAfter: Math.ceil((e.blockedUntil - t) / 1000) };
    if (e.count >= this.limit) return { allowed: false, retryAfter: Math.ceil((e.windowStart + this.windowMs - t) / 1000) };
    return { allowed: true, retryAfter: 0 };
  }

  /** Current state without counting. */
  check(key: string): LimitState {
    const t = this.now();
    return this.stateOf(this.live(this.slot(key, t), t), t);
  }

  /**
   * Counts a hit of `weight` units and returns the state after it. A hit is allowed while the count before it is
   * under the limit (the hit that reaches or crosses the limit still passes; overshoot is at most one weight).
   */
  hit(key: string, weight = 1): LimitState {
    const t = this.now();
    this.sweep(t);
    const k = this.slot(key, t);
    let e = this.live(k, t);
    if (e && e.blockedUntil > t) return this.stateOf(e, t);
    if (e && e.count >= this.limit) return this.stateOf(e, t);
    if (!e) {
      e = { count: 0, windowStart: t, blockedUntil: 0 };
      this.entries.set(k, e);
    }
    e.count += Math.max(1, weight);
    if (e.count >= this.limit && this.blockMs > 0) e.blockedUntil = t + this.blockMs;
    return { allowed: true, retryAfter: 0 };
  }

  /** Forget the key (e.g. after a successful login). The shared overflow bucket is never reset this way. */
  reset(key: string): void {
    this.entries.delete(key);
  }

  /** Drops expired entries, at most once per window unless forced (map full). */
  private sweep(t: number, force = false): void {
    if (!force && t - this.lastSweep < this.windowMs) return;
    this.lastSweep = t;
    for (const [key, e] of this.entries) {
      if (e.blockedUntil <= t && t - e.windowStart >= this.windowMs) this.entries.delete(key);
    }
  }
}

/**
 * Limiter key of an IP (SEC-5A, Fable S2 / Astra SEC-09): IPv4 as is, IPv4-mapped IPv6 as the IPv4,
 * other IPv6 addresses collapsed to their /64 prefix (one subscriber usually gets a whole /64).
 * Unparsable values stay as they are.
 */
export function ipKey(raw: string): string {
  let s = raw.trim().toLowerCase();
  if (s.startsWith("[")) s = s.slice(1, s.includes("]") ? s.indexOf("]") : undefined);
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  if (!s.includes(":")) return s;
  // A trailing dotted quad (IPv4-mapped and other embedded forms) becomes two hextets.
  const quad = /^(.*:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (quad) {
    const [a, b, c, d] = quad.slice(2).map(Number) as [number, number, number, number];
    s = `${quad[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return s;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const groups = halves.length === 2 ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return s;
  const n = groups.map((g) => parseInt(g, 16));
  // ::ffff:a.b.c.d is an IPv4 client.
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) return [n[6]! >> 8, n[6]! & 255, n[7]! >> 8, n[7]! & 255].join(".");
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}

/** Client IP: `CF-Connecting-IP` (trusted: the server only listens on localhost behind the tunnel), then the first `X-Forwarded-For`. */
export function clientIp(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const xff = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return xff || "local";
}

/** Limiter key of the client: `ipKey(clientIp(headers))`. */
export function clientKey(headers: Headers): string {
  return ipKey(clientIp(headers));
}

const MINUTE = 60_000;

/** Category query parameters that switch a listing to the dynamic `[locale]/filtered/…` route (besides `p.*`). */
export const FILTER_PARAMS: readonly string[] = ["page", "sort", "brands", "flags", "instock", "min", "max", "nacteno"];

/** The query string carries listing filters, sort or paging. */
export function hasListingParams(keys: Iterable<string>): boolean {
  for (const k of keys) if (FILTER_PARAMS.includes(k) || k.startsWith("p.")) return true;
  return false;
}

/**
 * Per-IP limits apply only to requests that came through Cloudflare (`CF-Connecting-IP`). The app listens on
 * localhost only and the tunnel always sets the header, so a request without it comes from the machine itself:
 * the e2e run (many workers from one address trip even `all`) and the post-deploy image prewarm
 * (`scripts/warm-images.mjs --all`, ~10 000 optimizer requests, PERF-5). The wrong-code limiter is always on.
 */
export function limitsApply(env: Record<string, string | undefined>, headers: Headers): boolean {
  void env;
  return headers.has("cf-connecting-ip");
}

/** Unprefixed paths answered per request with live Shoptet API calls (cart, checkout, search, API routes). */
const COSTLY_PREFIXES = ["/api/", "/checkout", "/e2e-add", "/kosik", "/vyhledavani"];
/** Cart and checkout: their own global bucket, so a listing flood cannot lock buyers out (SEC-5A). */
const RESERVED_PREFIXES = ["/checkout", "/e2e-add", "/kosik"];

const under = (path: string, prefixes: readonly string[]) =>
  prefixes.some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`));

/**
 * True for requests that skip the static/ISR copy and spend Headless points or REST calls on every hit:
 * the routes above and filtered/sorted/paged listings (any non-root page with listing parameters).
 * `path` is the pathname without the locale prefix (`splitLocalePath`).
 */
export function isCostlyRequest(path: string, keys: Iterable<string>): boolean {
  if (under(path, COSTLY_PREFIXES)) return true;
  return path !== "/" && hasListingParams(keys);
}

/** Upper bound for `?nacteno=` when weighting a request (the listing never loads more pages than this). */
export const MAX_WEIGHTED_PAGES = 10;

/**
 * How a request counts against the limits (SEC-5A):
 * - `action`: server actions with `Next-Action` and every other non-GET/HEAD request outside `/api/` (a form POST
 *   to a page runs a server action without that header, e.g. the newsletter `<form action>` without JS);
 * - `reserved`: cart and checkout pages;
 * - `costly`: search, API routes and filtered listings, weighted in budget units of ~1 300 Headless points
 *   (one cold listing page; measured 1 241–1 301): a listing is `nacteno` pages + its filters (671 points, one unit),
 *   search 2 (perPage 20 ~1 600 points), API routes 1;
 * - `plain`: static and ISR pages, files.
 */
export type RequestKind = "action" | "reserved" | "costly" | "plain";

export function requestCost(method: string, path: string, params: URLSearchParams, nextAction: boolean): { kind: RequestKind; weight: number } {
  const m = method.toUpperCase();
  if (nextAction || (m !== "GET" && m !== "HEAD" && !path.startsWith("/api/"))) return { kind: "action", weight: 1 };
  if (under(path, RESERVED_PREFIXES)) return { kind: "reserved", weight: 1 };
  if (!isCostlyRequest(path, params.keys())) return { kind: "plain", weight: 0 };
  if (path.startsWith("/api/")) return { kind: "costly", weight: 1 };
  if (under(path, ["/vyhledavani"])) return { kind: "costly", weight: 2 };
  const loaded = Number.parseInt(params.get("nacteno") ?? "", 10);
  const pages = Number.isFinite(loaded) ? Math.min(Math.max(loaded, 1), MAX_WEIGHTED_PAGES) : 1;
  return { kind: "costly", weight: pages + 1 };
}

/** Single key of the process-wide (all clients together) limiters. */
export const GLOBAL_KEY = "global";

/** Process-wide limiters used by the proxy. Per-IP ones are keyed by `ipKey` (IPv6 per /64). */
export const limiters = {
  /** Wrong access codes: 5 per 10 min, then 15 min blocked. A success resets the key. */
  code: new WindowLimiter({ limit: 5, windowMs: 10 * MINUTE, blockMs: 15 * MINUTE }),
  /** Server actions and form POSTs to pages (`requestCost` kind `action`): 60 per minute per IP. */
  action: new WindowLimiter({ limit: 60, windowMs: MINUTE }),
  /**
   * Uncached pages and API routes (`isCostlyRequest`): 300 budget units per minute per IP (`requestCost` weight;
   * a filtered listing with its filters is 2 units, ~2 000 points).
   */
  costly: new WindowLimiter({ limit: 300, windowMs: MINUTE }),
  /**
   * Everything the proxy sees (pages, RSC navigations and prefetches, API): 3000 per minute. Router prefetching made
   * ~590 requests in four page views with scrolling, and the proxy cannot tell prefetches apart (Next strips the
   * Flight headers before the proxy; skipping them via the matcher would bypass the gate). Costly calls are capped by `action`.
   */
  all: new WindowLimiter({ limit: 3000, windowMs: MINUTE }),
  /**
   * Image optimizer (`/_next/image` and the `/img/…webp` route, PERF-6): 600 per minute per IP. Optimized copies are cached on disk, a cache miss
   * costs CPU and disk on the shared machine (SEC-05). A category page with ten loaded pages asks for ~250.
   */
  image: new WindowLimiter({ limit: 600, windowMs: MINUTE }),
  /**
   * All clients together (SEC-5A, Fable S1 / Astra SEC-02): the Headless budget refills 9 000 points/s
   * (540 000/min). Costly requests may spend 300 units/min (~390 000 points, ~6 500/s), cart, checkout and actions
   * 200 requests/min on their own (~660 points each, ~2 200/s), so even a distributed flood stays under the refill
   * rate and buyers keep a reserve. Static and ISR pages are not counted.
   */
  global: {
    costly: new WindowLimiter({ limit: 300, windowMs: MINUTE }),
    reserved: new WindowLimiter({ limit: 200, windowMs: MINUTE }),
  },
};
