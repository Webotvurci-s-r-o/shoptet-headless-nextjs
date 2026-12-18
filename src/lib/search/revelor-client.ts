import "server-only";
import { DEFAULT_LOCALE } from "@/config/locales";
import { traceCall } from "@/lib/hood/collect";
import { REVELOR, REVELOR_FE_KEY } from "@/config/search";
import { lookupRoute, normalizePath, type RouteIndex } from "@/lib/routing/route-index";
import { getRouteIndex } from "@/lib/routing/server";
import type { CatalogLookup, RevelorQuery, RevelorRecommendResponse, RevelorSearchResponse } from "./revelor";

/**
 * HTTP client for Revelor. Public endpoints (/api/public/*) need only the tenant ID; the server key
 * (`REVELOR_API`, Bearer rvlr_…) is used just for /v1 health checks and never leaves the server.
 */
const baseUrl = () => (process.env.REVELOR_API_URL?.trim() || REVELOR.defaultBaseUrl).replace(/\/+$/, "");
const apiKey = () => process.env.REVELOR_API?.trim() || "";

/** Per-request budget; `REVELOR_TIMEOUT_MS` overrides it (measurements, slower hosts). */
const timeoutMs = () => Number(process.env.REVELOR_TIMEOUT_MS) || REVELOR.timeoutMs;

export const hasRevelorKey = () => apiKey().length > 0;

type Params = Record<string, string | number | readonly string[] | undefined>;

async function getJson<T>(path: string, params: Params, init: { auth?: boolean; cache?: boolean } = {}): Promise<T> {
  const url = new URL(baseUrl() + path);
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) for (const x of v) url.searchParams.append(k, x);
    else if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { Accept: "application/json", "X-Tenant": REVELOR.projectId };
  if (init.auth) headers.Authorization = `Bearer ${apiKey()}`;
  else if (REVELOR_FE_KEY) headers["X-API-Key"] = REVELOR_FE_KEY;
  const call = async (): Promise<T> => {
    const started = performance.now();
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs()),
      ...(init.cache ? { next: { revalidate: REVELOR.revalidateSeconds } } : { cache: "no-store" as const }),
    });
    if (process.env.NODE_ENV !== "production") {
      console.info(`[revelor] ${path} ${res.status} ${Math.round(performance.now() - started)} ms`);
    }
    if (!res.ok) throw new Error(`Revelor ${path} HTTP ${res.status}`);
    return (await res.json()) as T;
  };
  // Public calls show in the hood panel as a remote API (kind "search", name "Revelor"); health checks do not.
  if (init.auth) return call();
  return traceCall({ name: "Revelor", kind: "search", cacheable: init.cache === true, revalidate: init.cache ? REVELOR.revalidateSeconds : null }, call);
}

const langParam = (lang: string) => (lang === DEFAULT_LOCALE ? undefined : lang);

/** `category` repeated = OR over exact categories (measured 13. 12.; `categories`, `filters[…]` are ignored). */
export function revelorSearch({ q, page, pageSize, lang, categories }: RevelorQuery): Promise<RevelorSearchResponse> {
  return getJson(
    "/api/public/search",
    { q, projectId: REVELOR.projectId, page, page_size: pageSize, language: langParam(lang), category: categories },
    // Free text is visitor input: not stored in the Next data cache (one entry per typed query would grow without bound).
    // Revelor's own CDN still answers repeated queries for 30–60 s.
    { cache: !q.trim() },
  );
}

export type RevelorPlacement = "product_detail" | "cart" | "homepage";

/** Anonymous recommendations (no visitor ID: we do not set Revelor's tracking cookie). */
export function revelorRecommend(
  placement: RevelorPlacement,
  opts: { productGuid?: string; cartProductGuids?: string[]; lang: string },
): Promise<RevelorRecommendResponse> {
  return getJson(
    "/api/public/recommendations/smart",
    {
      projectId: REVELOR.projectId,
      placement,
      product_id: opts.productGuid,
      cart_product_ids: opts.cartProductGuids?.join(","),
      language: langParam(opts.lang),
    },
    { cache: true },
  );
}

// Health gate + circuit breaker (per server instance). An empty or down index is skipped without
// paying the request timeout on every keystroke.
let health: { ok: boolean; until: number } | null = null;
let cooldownUntil = 0;

interface SearchEngineHealth {
  status?: string;
  products_indexed?: number;
}

export async function isRevelorAvailable(now = Date.now()): Promise<boolean> {
  if (now < cooldownUntil) return false;
  if (health && now < health.until) return health.ok;
  let ok = false;
  try {
    // Cached fetch: a no-store fetch inside a static/ISR render throws Next's dynamic-usage error.
    const h = await getJson<SearchEngineHealth>("/v1/health/search-engine", {}, { auth: true, cache: true });
    ok = (h.products_indexed ?? 0) > 0 && h.status !== "down";
  } catch (err) {
    console.warn("[revelor] health check failed:", err instanceof Error ? err.message : err);
  }
  health = { ok, until: now + REVELOR.healthTtlMs };
  return ok;
}

export function reportRevelorError(err: unknown): void {
  cooldownUntil = Date.now() + REVELOR.cooldownMs;
  console.warn("[revelor] falling back to local search:", err instanceof Error ? err.message : err);
}

export function catalogLookup(index: RouteIndex): CatalogLookup {
  const byGuid = new Map<string, string>();
  const categoryGuids = new Set<string>();
  for (const t of Object.values(index.routes)) {
    if (t.type === "product" && t.guid) byGuid.set(t.guid, t.indexName);
    if (t.type === "category") categoryGuids.add(t.guid);
  }
  return {
    byUrl(url) {
      let path: string;
      try {
        path = normalizePath(url);
      } catch {
        return null;
      }
      const t = lookupRoute(index, path);
      if (t?.type === "product") return { type: "product", indexName: t.indexName };
      if (t?.type === "category") return { type: "category", indexName: t.indexName, name: t.name, path };
      return null;
    },
    productByGuid: (guid) => byGuid.get(guid) ?? null,
    // Sorted: the same scope gives the same URL, so Revelor's CDN and the Next data cache can hit.
    categoryGuids: [...categoryGuids].sort(),
  };
}

const lookups = new WeakMap<RouteIndex, CatalogLookup>();

export async function getCatalogLookup(lang: string): Promise<CatalogLookup> {
  const index = await getRouteIndex(lang);
  let lookup = lookups.get(index);
  if (!lookup) {
    lookup = catalogLookup(index);
    lookups.set(index, lookup);
  }
  return lookup;
}
