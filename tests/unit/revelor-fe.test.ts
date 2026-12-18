import { describe, expect, it, vi } from "vitest";
import { isRevelorFeEnabled, sessionId, trackSearch, type FeEnv } from "@/lib/search/revelor-fe";

function env(over: Partial<FeEnv> = {}): FeEnv & { calls: [string, RequestInit][] } {
  const calls: [string, RequestInit][] = [];
  const store = new Map<string, string>();
  return {
    calls,
    key: "fe_public",
    baseUrl: "https://rv.test",
    fetch: vi.fn((url: string | URL | Request, init?: RequestInit) => {
      calls.push([String(url), init ?? {}]);
      return Promise.resolve(new Response("{}"));
    }) as unknown as typeof fetch,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    isBot: false,
    now: () => new Date("2026-12-11T10:00:00Z"),
    random: () => "abcdef1234567890",
    ...over,
  };
}

describe("Revelor FE", () => {
  it("is off without a key and sends nothing", () => {
    expect(isRevelorFeEnabled("")).toBe(false);
    const e = env({ key: "" });
    expect(trackSearch({ query: "len" }, e)).toBe(false);
    expect(e.calls).toHaveLength(0);
  });

  it("skips bots and empty queries", () => {
    const bot = env({ isBot: true });
    expect(trackSearch({ query: "len" }, bot)).toBe(false);
    const e = env();
    expect(trackSearch({ query: "  " }, e)).toBe(false);
    expect(e.calls).toHaveLength(0);
  });

  it("posts a search event with the public key and tenant, never consent", () => {
    const e = env();
    expect(trackSearch({ query: "len", resultsCount: 7, url: "/vyhledavani/?q=len" }, e)).toBe(true);
    const [url, init] = e.calls[0] ?? ["", {}];
    expect(url).toBe("https://rv.test/api/search/track");
    expect(init.headers).toMatchObject({ "X-API-Key": "fe_public", "X-Tenant": "656562", "X-Consent": "none" });
    expect(JSON.parse(String(init.body))).toMatchObject({
      event_type: "search",
      query: "len",
      results_count: 7,
      session_id: "session_1796983200000_abcdef123456",
    });
  });

  it("keeps one session per tab", () => {
    const e = env();
    const first = sessionId(e);
    expect(sessionId({ ...e, random: () => "zzzzzzzzzzzzzz" })).toBe(first);
  });
});
