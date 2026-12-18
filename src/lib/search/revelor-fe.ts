/**
 * Revelor FE API (browser side). Turns itself on only when `NEXT_PUBLIC_REVELOR_FE_KEY` is set;
 * without it every function is a silent no-op and search keeps running on the server (Revelor BE or local).
 *
 * Today it sends search tracking (`POST /api/search/track`), which feeds Revelor's click scoring.
 * No consent banner in the demo → events go as `X-Consent: none`, without `visitor_id`, session only
 * in sessionStorage (same contract as Revelor-Generator-v2 `searchTracker.js`).
 */
import { REVELOR, REVELOR_FE_KEY, REVELOR_FE_URL } from "@/config/search";

export type FeEnv = {
  key: string;
  baseUrl: string;
  fetch: typeof fetch;
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  isBot: boolean;
  now: () => Date;
  random: () => string;
};

export type SearchEvent = { query: string; resultsCount?: number; url?: string };

const SESSION_KEY = "rvlr_session_id";

export function isRevelorFeEnabled(key: string = REVELOR_FE_KEY): boolean {
  return key.trim().length > 0;
}

export function feHeaders(key: string): Record<string, string> {
  return { "Content-Type": "application/json", "X-Tenant": REVELOR.projectId, "X-API-Key": key, "X-Consent": "none" };
}

/** `session_<ms>_<12 chars>`, kept per tab. */
export function sessionId(env: Pick<FeEnv, "storage" | "now" | "random">): string {
  const existing = env.storage?.getItem(SESSION_KEY);
  if (existing) return existing;
  const id = `session_${env.now().getTime()}_${env.random().slice(0, 12)}`;
  env.storage?.setItem(SESSION_KEY, id);
  return id;
}

export function searchEventBody(event: SearchEvent, session: string, now: Date): Record<string, unknown> {
  const body: Record<string, unknown> = {
    event_type: "search",
    query: event.query,
    session_id: session,
    search_type: "manual",
    timestamp: now.toISOString(),
  };
  if (event.url) body.url = event.url;
  if (event.resultsCount !== undefined) body.results_count = event.resultsCount;
  return body;
}

/** Fire-and-forget; never throws and never blocks navigation. Returns whether a request was sent. */
export function trackSearch(event: SearchEvent, env: FeEnv = browserEnv()): boolean {
  if (!isRevelorFeEnabled(env.key) || env.isBot || event.query.trim().length === 0) return false;
  const body = searchEventBody(event, sessionId(env), env.now());
  env
    .fetch(`${env.baseUrl}/api/search/track`, {
      method: "POST",
      headers: feHeaders(env.key),
      body: JSON.stringify(body),
      keepalive: true,
    })
    .catch(() => undefined);
  return true;
}

function browserEnv(): FeEnv {
  const w = typeof window === "undefined" ? undefined : window;
  let storage: FeEnv["storage"] = null;
  try {
    storage = w?.sessionStorage ?? null;
  } catch {
    storage = null;
  }
  return {
    key: REVELOR_FE_KEY,
    baseUrl: REVELOR_FE_URL,
    fetch: (...args) => fetch(...args),
    storage,
    // Playwright and other automation must not pollute Revelor's click data.
    isBot: !w || w.navigator.webdriver === true,
    now: () => new Date(),
    random: () => (w?.crypto?.randomUUID?.() ?? String(Math.random())).replace(/[^a-z0-9]/gi, ""),
  };
}
