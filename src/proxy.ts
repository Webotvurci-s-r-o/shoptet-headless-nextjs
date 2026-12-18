import { NextResponse, type NextRequest } from "next/server";
import { BLOG_INDEX, PAGE_WORD } from "@/config/content";
import {
  ACCESS_COOKIE,
  ACCESS_PARAM,
  CDN_NO_STORE,
  NOINDEX,
  accessConfigFrom,
  accessCookieOptions,
  accessToken,
  cdnNoStore,
  decideAccess,
  decideGateForm,
  isGatePath,
  isPublicAsset,
  noindexFrom,
  type GateConfig,
  type GateDecision,
} from "@/lib/access/gate";
import {
  GLOBAL_KEY,
  clientKey,
  hasListingParams,
  limiters,
  limitsApply,
  requestCost,
  type LimitState,
} from "@/lib/access/rate-limit";
import { SITE_URL } from "@/config/site";
import { EDGE_IMAGE_PREFIX } from "@/config/images";
import { DEFAULT_LOCALE, LOCALE_HEADER, localePath, pagePathFor, splitLocalePath } from "@/i18n/locale";

/** Routes outside `app/[locale]` (route handlers); they get the locale header but no locale segment. */
const UNLOCALIZED = ["/checkout", "/e2e-add"];
/** The access gate page lives at `app/pristup` for both locales (`/pristup/`, `/en/access/`). */
const GATE_ROUTE = "/pristup/";

/** Last path segment looks like a file (`/robots.txt`, `/x.png`). */
const FILE_RE = /\.[A-Za-z0-9]+$/;
/** The image optimizer route (`/_next/image/` with `trailingSlash`): limited and marked noindex by the proxy, never rewritten. */
export const IMAGE_ROUTE = "/_next/image";
/** Edge-cacheable image route (PERF-6, src/app/img): same limit bucket, noindex and gate exemption as the optimizer. */
export const EDGE_IMAGE_ROUTE = EDGE_IMAGE_PREFIX;
export const isImageRoute = (pathname: string) =>
  pathname === IMAGE_ROUTE || pathname === `${IMAGE_ROUTE}/` || pathname.startsWith(EDGE_IMAGE_ROUTE);

function setCdnNoStore(response: NextResponse): void {
  for (const [name, value] of Object.entries(CDN_NO_STORE)) response.headers.set(name, value);
}

/**
 * Trailing-slash redirect target (`skipTrailingSlashRedirect` in next.config.ts hands it to the proxy, so the 308 gets
 * `X-Robots-Tag` too). Same rules as Next with `trailingSlash: true`: pages get the slash, file-like last segments
 * lose it, `/.well-known/…` is left alone. Null when the path is already canonical.
 */
export function trailingSlashTarget(pathname: string): string | null {
  if (pathname === "/" || pathname.startsWith("/.well-known/")) return null;
  const trimmed = pathname.replace(/\/+$/, "");
  const last = trimmed.slice(trimmed.lastIndexOf("/") + 1);
  if (last.includes(".")) return pathname.endsWith("/") ? trimmed : null;
  return pathname.endsWith("/") ? null : `${pathname}/`;
}

/**
 * Locale routing (docs/decisions/2026-12-12-locale-currency.md):
 * - `/x/` (Czech, no prefix) is rewritten to `/cs/x/` internally, `/en/x/` passes through,
 *   a direct `/cs/x/` redirects to `/x/` (one canonical URL).
 * - Category URLs with filter/sort/page parameters are served by the dynamic route `[locale]/filtered/…`
 *   (same URL for the visitor). Without parameters the static, ISR-cached `[...slug]` page answers.
 * - Every request carries `x-app-locale` for server actions and route handlers (root params are not available there).
 */
function route(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // Not locale-routed: API routes and files. (They only reach the proxy so the access gate can see them.)
  if (pathname.startsWith("/api/")) return NextResponse.next();
  if (FILE_RE.test(pathname)) {
    // Cloudflare caches responses of URLs with a file extension, 404s included (Fable S9): only real public files may be cached.
    const response = NextResponse.next();
    if (!isPublicAsset(pathname)) setCdnNoStore(response);
    return response;
  }
  if (pathname === `/${DEFAULT_LOCALE}` || pathname.startsWith(`/${DEFAULT_LOCALE}/`)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(DEFAULT_LOCALE.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }
  const { locale, path } = splitLocalePath(pathname);
  // Czech blog slugs under /en/ go to the English journal (`/en/denik-vylohy/pece-o-len/` -> `/en/journal/caring-for-linen/`).
  if (locale !== DEFAULT_LOCALE && path.split("/")[1] === BLOG_INDEX.cs) {
    const url = request.nextUrl.clone();
    url.pathname = localePath(locale, pagePathFor(path, locale));
    return NextResponse.redirect(url, 308);
  }
  // Czech pagination word under the English journal (`/en/journal/strana-2/` -> `/en/journal/page-2/`).
  const legacyPage = locale !== DEFAULT_LOCALE ? /^(\/[^/]+\/)strana-(\d{1,3})\/$/.exec(path) : null;
  if (legacyPage && legacyPage[1] === `/${BLOG_INDEX[locale]}/`) {
    const url = request.nextUrl.clone();
    url.pathname = localePath(locale, `${legacyPage[1]}${PAGE_WORD.en}-${legacyPage[2]}/`);
    return NextResponse.redirect(url, 308);
  }
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, locale);

  const url = request.nextUrl.clone();
  if (isGatePath(pathname)) {
    url.pathname = GATE_ROUTE;
    return NextResponse.rewrite(url, { request: { headers } });
  }
  if (UNLOCALIZED.some((p) => path === p || path.startsWith(`${p}/`))) {
    // Unprefixed `/checkout/` keeps no header: requestLocale() then falls back to the Referer (EN cart → EUR).
    if (pathname === path) return NextResponse.next();
    url.pathname = path;
    return NextResponse.rewrite(url, { request: { headers } });
  }
  const filtered = hasListingParams(searchParams.keys());
  // Search results have their own `page` parameter.
  const toFiltered = filtered && path !== "/" && !path.startsWith("/filtered") && !path.startsWith("/vyhledavani");
  url.pathname = `/${locale}${toFiltered ? "/filtered" : ""}${path}`;
  return NextResponse.rewrite(url, { request: { headers } });
}

/** The gate form posts to its own page (plain HTML form, no server action); the proxy answers it. */
async function gateForm(request: NextRequest, gate: GateConfig): Promise<GateDecision> {
  let form: FormData | null = null;
  try {
    form = await request.formData();
  } catch {
    form = null;
  }
  return decideGateForm(gate, request.nextUrl.pathname, { code: form?.get("code"), next: form?.get("next") });
}

const tooMany = (retryAfter: number) =>
  NextResponse.json({ error: "too many requests" }, { status: 429, headers: { "Retry-After": String(retryAfter) } });

/** Gate page with the "too many attempts" message and status 429. */
function lockedGate(request: NextRequest, retryAfter: number): NextResponse {
  const { locale } = splitLocalePath(request.nextUrl.pathname);
  const url = request.nextUrl.clone();
  url.pathname = GATE_ROUTE;
  url.search = `?locked=${Math.ceil(retryAfter / 60)}`;
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, locale);
  const response = NextResponse.rewrite(url, { status: 429, request: { headers } });
  response.headers.set("Retry-After", String(retryAfter));
  return response;
}

/**
 * Production only: Cloudflare Tunnel forwards `X-Forwarded-Proto`; a plain-HTTP request goes to HTTPS (308).
 * Only for requests that came through Cloudflare (`CF-Connecting-IP`), so a local `next start` on http keeps working.
 */
function forceHttps(request: NextRequest): NextResponse | null {
  if (process.env.NODE_ENV !== "production" || !request.headers.has("cf-connecting-ip")) return null;
  if (request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() !== "http") return null;
  return NextResponse.redirect(httpsTarget(request.nextUrl, request.headers.get("host")), 308);
}

/**
 * HTTPS target of a plain-HTTP request (SEC-5A, Fable S7 / Astra SEC-12): the host comes from the configured public
 * origin (`SITE_URL`), never from `X-Forwarded-Host`. Only path and query are kept. The `Host` header is the fallback
 * when no public origin is configured (local default `localhost`).
 */
export function httpsTarget(url: URL, hostHeader: string | null, siteUrl: string = SITE_URL): URL {
  const site = new URL(siteUrl);
  const host = site.hostname === "localhost" && hostHeader ? hostHeader : site.host;
  return new URL(`${url.pathname}${url.search}`, `https://${host}`);
}

/** Gate on: the access decision plus rate limits on code attempts and server actions. */
async function gated(request: NextRequest, gate: GateConfig, ip: string): Promise<NextResponse> {
  const { pathname, searchParams } = request.nextUrl;
  const action = request.headers.has("next-action");
  const tryingCode = (request.method === "POST" && !action && isGatePath(pathname)) || searchParams.has(ACCESS_PARAM);
  if (tryingCode) {
    const state = limiters.code.check(ip);
    if (!state.allowed) return lockedGate(request, state.retryAfter);
  }
  const decision =
    request.method === "POST" && !action && isGatePath(pathname)
      ? await gateForm(request, gate)
      : await decideAccess({
          config: gate,
          pathname,
          search: searchParams,
          cookie: request.cookies.get(ACCESS_COOKIE)?.value,
          method: request.method,
          action,
        });
  if (tryingCode) {
    if (decision.type === "grant") limiters.code.reset(ip);
    else if (decision.type === "deny") {
      limiters.code.hit(ip);
      const state = limiters.code.check(ip);
      if (!state.allowed) return lockedGate(request, state.retryAfter);
    }
  }
  if (decision.type === "pass") return route(request);
  if (decision.type === "block" || (decision.type === "deny" && pathname.startsWith("/api/"))) {
    return NextResponse.json({ error: "access code required" }, { status: 401 });
  }
  const target = new URL(decision.redirectTo, request.nextUrl);
  // 303 after a POST (the gate form): the browser follows with GET.
  const response = NextResponse.redirect(target, request.method === "GET" || request.method === "HEAD" ? 307 : 303);
  if (decision.type === "grant") {
    response.cookies.set(ACCESS_COOKIE, await accessToken(gate), accessCookieOptions(process.env.NODE_ENV === "production"));
  }
  return response;
}

/**
 * Limits (gate on or production, gate on or off). Runs before the gate, so requests without the cookie count too.
 * Per IP: everything, then actions (incl. form POSTs to pages) or costly routes (weighted). Then the process-wide
 * buckets: costly routes share one, cart/checkout/actions have their own reserve (`limiters.global`).
 */
function limitState(request: NextRequest, ip: string): LimitState {
  const all = limiters.all.hit(ip);
  if (!all.allowed) return all;
  const { pathname, searchParams } = request.nextUrl;
  const { kind, weight } = requestCost(request.method, splitLocalePath(pathname).path, searchParams, request.headers.has("next-action"));
  if (kind === "plain") return all;
  if (kind === "costly") {
    const own = limiters.costly.hit(ip, weight);
    return own.allowed ? limiters.global.costly.hit(GLOBAL_KEY, weight) : own;
  }
  const own = kind === "action" ? limiters.action.hit(ip) : all;
  return own.allowed ? limiters.global.reserved.hit(GLOBAL_KEY) : own;
}

/** `/_next/image` and `/img/…`: per-IP limit and noindex only; the URL is passed on untouched. */
function imageRequest(request: NextRequest, noindex: boolean): NextResponse {
  if ((accessConfigFrom(process.env) !== null || process.env.NODE_ENV === "production") && limitsApply(process.env, request.headers)) {
    const state = limiters.image.hit(clientKey(request.headers));
    if (!state.allowed) return withNoindex(tooMany(state.retryAfter), noindex);
  }
  return withNoindex(NextResponse.next(), noindex);
}

/** Not found, with noindex and CDN no-store (the sitemap while indexing is off). */
function notFound(): NextResponse {
  const response = new NextResponse("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  setCdnNoStore(response);
  return withNoindex(response, true);
}

/** `X-Robots-Tag: noindex, nofollow` on any response when indexing is off (gate on or `DEMO_NOINDEX`). */
function withNoindex<T extends NextResponse>(response: T, noindex: boolean): T {
  if (noindex) response.headers.set("X-Robots-Tag", NOINDEX);
  return response;
}

/**
 * Entry point: HTTPS redirect, the trailing-slash redirect, rate limits, the optional access gate (`DEMO_ACCESS_CODE`,
 * see src/lib/access/gate.ts) and the locale routing. Gate off (no env) = routing only (plus the limits in production).
 * Gate on or `DEMO_NOINDEX=1` = every response carries `X-Robots-Tag: noindex, nofollow` (redirects and `/_next/image`
 * included) and `/sitemap.xml` is a 404 (CDN no-store on everything only with the gate).
 */
export async function proxy(request: NextRequest) {
  const noindex = noindexFrom(process.env);
  const https = forceHttps(request);
  if (https) return withNoindex(https, noindex);
  const { pathname } = request.nextUrl;
  if (isImageRoute(pathname)) return imageRequest(request, noindex);
  const slash = trailingSlashTarget(pathname);
  if (slash !== null) {
    // Plain URL, not NextURL: NextURL reformats the trailing slash by its own config.
    return withNoindex(NextResponse.redirect(new URL(`${slash}${request.nextUrl.search}`, request.url), 308), noindex);
  }
  if (noindex && pathname === "/sitemap.xml") return notFound();
  const gate = accessConfigFrom(process.env);
  const ip = clientKey(request.headers);
  const limited = (gate !== null || process.env.NODE_ENV === "production") && limitsApply(process.env, request.headers);
  if (limited) {
    const state = limitState(request, ip);
    if (!state.allowed) return withNoindex(tooMany(state.retryAfter), noindex);
  }
  if (!gate) return withNoindex(route(request), noindex);
  const response = await gated(request, gate, ip);
  withNoindex(response, true);
  if (cdnNoStore(request.nextUrl.pathname, request.method)) setCdnNoStore(response);
  return response;
}

export const config = {
  // Everything except Next internals (`/_next/…` with the slash: `/_nextx/…` must still be gated), plus the image
  // optimizer (own limit and noindex, SEC-5A). API routes and files are let through by `route`; the gate sees them first.
  matcher: ["/((?!_next/).*)", "/_next/image", "/_next/image/"],
};
