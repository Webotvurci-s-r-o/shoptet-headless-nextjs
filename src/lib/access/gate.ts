/**
 * Shared-code access gate (DEPLOY-1, hardened in SEC-2). Pure and edge-safe (Web Crypto only), used by `src/proxy.ts`.
 * Active only when `DEMO_ACCESS_CODE` is set and non-empty.
 * The cookie holds HMAC-SHA256(DEMO_ACCESS_SECRET, "v1:" + code), never the code or its plain hash.
 */
import { splitLocalePath, type Locale } from "@/i18n/locale";

export const ACCESS_COOKIE = "demo_access";
export const ACCESS_PARAM = "kod";
export const ACCESS_MAX_AGE = 60 * 60 * 24 * 30;
/** Gate page path per locale (the English one is rewritten to the single `app/pristup` route). */
export const GATE_PATH: Readonly<Record<Locale, string>> = { cs: "/pristup/", en: "/en/access/" };
export const NOINDEX = "noindex, nofollow";
const TOKEN_VERSION = "v1";

export interface GateConfig {
  code: string;
  secret: string;
}

/** The configured code, or null when the gate is off (unset or blank). */
export function accessCodeFrom(env: Record<string, string | undefined>): string | null {
  const code = env.DEMO_ACCESS_CODE?.trim();
  return code ? code : null;
}

/** `DEMO_NOINDEX` is on for `1` or `true` (any case). */
export function demoNoindexFrom(env: Record<string, string | undefined>): boolean {
  const v = env.DEMO_NOINDEX?.trim().toLowerCase();
  return v === "1" || v === "true";
}

/** No indexing: the gate is on or `DEMO_NOINDEX` is set. */
export function noindexFrom(env: Record<string, string | undefined>): boolean {
  return accessCodeFrom(env) !== null || demoNoindexFrom(env);
}

let warnedNoSecret = false;

/**
 * Code plus cookie secret, or null when the gate is off. `DEMO_ACCESS_SECRET` is required with the gate on;
 * without it the secret is derived from the code (a warning is logged once), so changing the code still logs everyone out.
 */
export function accessConfigFrom(env: Record<string, string | undefined>): GateConfig | null {
  const code = accessCodeFrom(env);
  if (!code) return null;
  const secret = env.DEMO_ACCESS_SECRET?.trim();
  if (secret) return { code, secret };
  if (!warnedNoSecret) {
    warnedNoSecret = true;
    console.warn("[access-gate] DEMO_ACCESS_SECRET is not set; deriving the cookie secret from DEMO_ACCESS_CODE.");
  }
  return { code, secret: `derived:${code}` };
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function sha256(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** Cookie value: HMAC-SHA256(secret, "v1:" + code) as hex. */
export async function accessToken({ code, secret }: GateConfig): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${TOKEN_VERSION}:${code}`)));
}

/** Constant-time string comparison (length is not secret: both sides are 64 hex chars). */
export function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Compares digests so the timing does not depend on the code length. */
export async function isValidCode(expected: string, candidate: string | null | undefined): Promise<boolean> {
  if (!candidate) return false;
  return safeEqual(await sha256(expected), await sha256(candidate));
}

export async function isValidCookie(config: GateConfig, cookie: string | null | undefined): Promise<boolean> {
  if (!cookie) return false;
  return safeEqual(await accessToken(config), cookie);
}

/** True for the gate page itself (any locale slug): `/pristup/`, `/access/`, `/en/access/`, `/en/pristup/`. */
export function isGatePath(pathname: string): boolean {
  const { path } = splitLocalePath(pathname);
  return /^\/(pristup|access)\/?$/.test(path);
}

/**
 * Public files that exist (public/ and app metadata files). An explicit list on purpose: "anything with an extension"
 * let `/cs/x.png` reach the app router. Fonts are hashed under `/_next/static/media/` (outside the proxy matcher).
 */
export const PUBLIC_FILES: ReadonlySet<string> = new Set([
  "/favicon.ico",
  "/icon.svg",
  "/apple-icon.png",
  "/manifest.webmanifest",
  "/robots.txt",
  "/sitemap.xml",
  "/icon-192.png",
  "/icon-512.png",
  "/webotvurci-w.svg",
  "/shoptet-premium-logo.svg",
]);
/** `public/editorial/[<dir>/]<name>.<webp|avif|…>`: plain names, at most one subfolder (`hero/`). */
const EDITORIAL_FILE = /^\/editorial\/(?:[A-Za-z0-9_-]+\/)?[A-Za-z0-9_-][A-Za-z0-9._-]*\.(?:jpe?g|png|webp|avif|svg)$/;

/**
 * Paths never gated for GET/HEAD: Next internals (`/_next/…`, normally outside the matcher), the listed public files
 * and the gate page. `/api/revalidate` is NOT exempt: once the webhook route exists it must verify the Shoptet
 * signature itself, and only then may it be added here.
 */
export function isExempt(pathname: string): boolean {
  return isPublicAsset(pathname) || isGatePath(pathname);
}

/** Static public files (Next internals, `PUBLIC_FILES`, editorial images): the only responses a CDN may cache. */
export function isPublicAsset(pathname: string): boolean {
  return pathname.startsWith("/_next/") || PUBLIC_FILES.has(pathname) || EDITORIAL_FILE.test(pathname);
}

/** CDN directives (Cloudflare and the standard `CDN-Cache-Control`); the browser `Cache-Control` stays untouched. */
export const CDN_NO_STORE: Readonly<Record<string, string>> = {
  "Cloudflare-CDN-Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
};

/**
 * Gate on: every response behind the gate must stay out of shared caches (Cloudflare caches URLs with a file
 * extension, e.g. a 404 page at `/cs/x.png`, and would serve it to visitors without the code). Only GET/HEAD
 * of public static files may be cached.
 */
export function cdnNoStore(pathname: string, method: string): boolean {
  return !(SAFE_METHODS.has(method.toUpperCase()) && isPublicAsset(pathname));
}

/** A same-site relative path or "/" (blocks `//host`, `/\host`, schemes, control characters and the gate itself). */
export function safeReturnPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return "/";
  const pathOnly = raw.split(/[?#]/)[0]!;
  if (isGatePath(pathOnly)) return "/";
  return raw;
}

export type GateDecision =
  | { type: "pass" }
  | { type: "grant"; redirectTo: string }
  | { type: "deny"; redirectTo: string }
  /** 401 without a redirect: server actions (`Next-Action`) and non-GET requests without a valid cookie. */
  | { type: "block" };

export interface GateInput {
  config: GateConfig | null;
  pathname: string;
  search: URLSearchParams;
  cookie: string | null | undefined;
  /** HTTP method (default GET). */
  method?: string;
  /** The request carries a `Next-Action` header (a server action call). */
  action?: boolean;
}

const SAFE_METHODS = new Set(["GET", "HEAD"]);

/** What the proxy does with a request: let it through, set the cookie (`?kod=`), send it to the gate page, or refuse it. */
export async function decideAccess({ config, pathname, search, cookie, method = "GET", action = false }: GateInput): Promise<GateDecision> {
  if (!config) return { type: "pass" };
  const { locale } = splitLocalePath(pathname);
  const gate = GATE_PATH[locale];
  const given = search.get(ACCESS_PARAM);
  if (given !== null) {
    const rest = new URLSearchParams(search);
    rest.delete(ACCESS_PARAM);
    const qs = rest.toString();
    const clean = safeReturnPath(`${pathname}${qs ? `?${qs}` : ""}`);
    if (await isValidCode(config.code, given)) return { type: "grant", redirectTo: clean };
    return { type: "deny", redirectTo: `${gate}?error=1&next=${encodeURIComponent(clean)}` };
  }
  if (await isValidCookie(config, cookie)) return { type: "pass" };
  // Server actions run on any matched path (and get forwarded between routes), so no exemption applies to them.
  if (action || !SAFE_METHODS.has(method.toUpperCase())) return { type: "block" };
  if (isExempt(pathname)) return { type: "pass" };
  const here = `${pathname}${search.size ? `?${search.toString()}` : ""}`;
  return { type: "deny", redirectTo: `${gate}?next=${encodeURIComponent(safeReturnPath(here))}` };
}

/** Result of the gate form POST (handled in the proxy, not by a server action). */
export async function decideGateForm(config: GateConfig, pathname: string, form: { code?: unknown; next?: unknown }): Promise<GateDecision> {
  const next = safeReturnPath(typeof form.next === "string" ? form.next : "");
  const given = typeof form.code === "string" ? form.code.trim() : "";
  if (await isValidCode(config.code, given)) return { type: "grant", redirectTo: next };
  const gate = GATE_PATH[splitLocalePath(pathname).locale];
  return { type: "deny", redirectTo: `${gate}?error=1&next=${encodeURIComponent(next)}` };
}

export const accessCookieOptions = (production: boolean) =>
  ({ httpOnly: true, secure: production, sameSite: "lax", maxAge: ACCESS_MAX_AGE, path: "/" }) as const;
