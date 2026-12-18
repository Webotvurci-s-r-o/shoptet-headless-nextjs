import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "graphql";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { headlessQuery, jwtExpiry, resetHeadlessState, ShoptetApiError } from "@/lib/shoptet/headless";
import { uncachedPost, type UncachedResponse } from "@/lib/shoptet/uncached-post";

vi.mock("@/lib/shoptet/uncached-post", () => ({ uncachedPost: vi.fn() }));
const postMock = vi.mocked(uncachedPost);

// In-memory stand-in for unstable_cache: one entry per key, like the real data cache.
const cacheStore = new Map<string, unknown>();
const cacheKeys: string[][] = [];
vi.mock("@/lib/shoptet/query-cache", () => ({
  cachedCall: async <T>(fn: () => Promise<T>, keyParts: string[]) => {
    cacheKeys.push(keyParts);
    const key = JSON.stringify(keyParts);
    if (!cacheStore.has(key)) cacheStore.set(key, await fn());
    return cacheStore.get(key) as T;
  },
}));

const doc = parse("query Test { shop { title } }") as TypedDocumentNode<
  { shop: { title: string } },
  Record<string, never>
>;

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });

const tokenBody = (token = "tok", expires = 900): UncachedResponse => ({
  status: 200,
  body: JSON.stringify({ access_token: token, expires_in: expires }),
});
/** Unsigned JWT with the given `exp` (seconds since epoch). */
const jwt = (exp: number) =>
  ["e30", Buffer.from(JSON.stringify({ exp })).toString("base64url"), "sig"].join(".");
const dataRes = () => json({ data: { shop: { title: "X" } } });

let fetchMock: ReturnType<typeof vi.fn>;
const tokenCalls = () => postMock.mock.calls.length;

beforeEach(() => {
  vi.stubEnv("SHOPTET_SHOP_URL", "https://shop.test/");
  vi.stubEnv("SHOPTET_HEADLESS_MERCHANT_TOKEN", "merchant");
  vi.stubEnv("SHOPTET_PRIVATE_API_TOKEN", "private");
  resetHeadlessState();
  cacheStore.clear();
  cacheKeys.length = 0;
  postMock.mockReset();
  postMock.mockImplementation(() => Promise.resolve(tokenBody()));
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function route(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  fetchMock.mockImplementation((url: string, init: RequestInit) => Promise.resolve(handler(String(url), init)));
}

function tokens(...list: Array<string | UncachedResponse>) {
  let i = 0;
  postMock.mockImplementation(() => {
    const t = list[Math.min(i++, list.length - 1)]!;
    return Promise.resolve(typeof t === "string" ? tokenBody(t) : t);
  });
}

describe("headlessQuery", () => {
  it("exchanges a token once and reuses it", async () => {
    route(() => dataRes());
    await headlessQuery(doc, {});
    await headlessQuery(doc, {});
    expect(tokenCalls()).toBe(1);
  });

  it("sends language and currency headers and no Origin on exchange", async () => {
    route(() => dataRes());
    await headlessQuery(doc, {}, { lang: "en", currency: "EUR" });
    const [exchangeUrl, exchangeHeaders] = postMock.mock.calls[0]!;
    expect(exchangeUrl).toBe("https://shop.test/action/HeadlessApi/token/");
    expect(exchangeHeaders).toEqual({ Authorization: "Bearer merchant" });
    const q = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(q.headers).toMatchObject({ "X-Language": "en", "X-Currency": "EUR", Authorization: "Bearer tok" });
  });

  it("refreshes the token 60 s before expiry", async () => {
    vi.useFakeTimers();
    route(() => dataRes());
    await headlessQuery(doc, {});
    vi.advanceTimersByTime(839_000);
    await headlessQuery(doc, {});
    expect(tokenCalls()).toBe(1);
    vi.advanceTimersByTime(2_000);
    await headlessQuery(doc, {});
    expect(tokenCalls()).toBe(2);
  });

  it("shares one exchange between concurrent requests", async () => {
    route(() => dataRes());
    await Promise.all([headlessQuery(doc, {}), headlessQuery(doc, {}), headlessQuery(doc, {})]);
    expect(tokenCalls()).toBe(1);
  });

  it("retries once with a new token on 401", async () => {
    tokens("tok1", "tok2");
    route((_u, init) =>
      (init.headers as Record<string, string>).Authorization === "Bearer tok1"
        ? new Response("", { status: 401 })
        : dataRes(),
    );
    await expect(headlessQuery(doc, {})).resolves.toEqual({ shop: { title: "X" } });
    expect(tokenCalls()).toBe(2);
  });

  it("gives up after a second 401", async () => {
    route(() => new Response("", { status: 401 }));
    await expect(headlessQuery(doc, {})).rejects.toMatchObject({ code: "HTTP_401" });
    expect(tokenCalls()).toBe(2);
  });

  it("retries 429 after Retry-After", async () => {
    let calls = 0;
    route(() => {
      return ++calls === 1 ? new Response("", { status: 429, headers: { "Retry-After": "0" } }) : dataRes();
    });
    await expect(headlessQuery(doc, {})).resolves.toBeDefined();
    expect(calls).toBe(2);
  });

  it("fails on errors in an HTTP 200 response", async () => {
    route(() => json({ data: null, errors: [{ message: "boom", extensions: { code: "BAD", requestId: "r1" } }] }));
    const err = await headlessQuery(doc, {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ShoptetApiError);
    expect(err).toMatchObject({ code: "BAD", requestId: "r1" });
  });

  it("retries UNAVAILABLE at most twice", async () => {
    let calls = 0;
    route(() => {
      calls++;
      return json({ errors: [{ message: "down", extensions: { code: "UNAVAILABLE" } }] });
    });
    await expect(headlessQuery(doc, {})).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(calls).toBe(3);
  });

  it("never sends the token exchange through Next's fetch", async () => {
    route(() => dataRes());
    await headlessQuery(doc, {});
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual(["https://shop.test/api/storefront"]);
  });

  it("does not exchange again when a concurrent request already refreshed the token", async () => {
    tokens("old", "new", "newer");
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let oldCalls = 0;
    route(async (_u, init) => {
      const auth = (init.headers as Record<string, string>).Authorization;
      if (auth === "Bearer old" && ++oldCalls > 1) {
        if (oldCalls === 3) await gate; // b's 401 arrives after a has refreshed
        return new Response("", { status: 401 });
      }
      return dataRes();
    });
    await headlessQuery(doc, {}); // caches "old"
    const a = headlessQuery(doc, {});
    const b = headlessQuery(doc, {});
    await a;
    release();
    await expect(b).resolves.toEqual({ shop: { title: "X" } });
    // Both requests got 401 with "old"; b reuses the "new" token a already fetched.
    expect(tokenCalls()).toBe(2);
  });

  it("uses the JWT exp when it is sooner than expires_in", async () => {
    vi.useFakeTimers();
    const exp = Math.floor(Date.now() / 1000) + 120;
    tokens(jwt(exp), "fresh");
    route(() => dataRes());
    await headlessQuery(doc, {});
    vi.advanceTimersByTime(61_000); // within the 60 s refresh margin of exp
    await headlessQuery(doc, {});
    expect(tokenCalls()).toBe(2);
  });

  it("rejects an already expired token from the exchange", async () => {
    tokens(jwt(Math.floor(Date.now() / 1000) - 10));
    route(() => dataRes());
    await expect(headlessQuery(doc, {})).rejects.toMatchObject({ code: "TOKEN_EXPIRED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a failed exchange", async () => {
    tokens({ status: 403, body: "" });
    await expect(headlessQuery(doc, {})).rejects.toMatchObject({ code: "TOKEN_EXCHANGE_FAILED", status: 403 });
  });
});

describe("headlessQuery cache", () => {
  it("keys cached queries without the access token, so a token rotation hits the cache", async () => {
    tokens("first", "second");
    route(() => dataRes());
    await headlessQuery(doc, {}, { tags: ["shop"], revalidate: 3600, lang: "en" });
    resetHeadlessState(); // next call exchanges a new token ("second")
    await headlessQuery(doc, {}, { tags: ["shop"], revalidate: 3600, lang: "en" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cacheKeys).toHaveLength(2);
    for (const key of cacheKeys) expect(key.join("|")).not.toMatch(/first|second|Bearer/);
    expect(cacheKeys[0]).toContain("en");
    expect((fetchMock.mock.calls[0]![1] as RequestInit).cache).toBe("no-store");
  });

  it("stores data with generation cost and time in the cache entry, and returns bare data", async () => {
    tokens("t");
    route(() => json({ data: { shop: { title: "X" } }, extensions: { cost: { queryCost: 562 } } }));
    const data = await headlessQuery(doc, {}, { tags: ["shop"], revalidate: 3600 });
    expect(data).toEqual({ shop: { title: "X" } });
    const [entry] = [...cacheStore.values()] as Array<{ data: unknown; cost: number | null; at: number }>;
    expect(entry).toMatchObject({ data: { shop: { title: "X" } }, cost: 562 });
    expect(entry!.at).toBeGreaterThan(0);
  });

  it("separates languages and leaves untagged queries (cart) uncached", async () => {
    route(() => dataRes());
    await headlessQuery(doc, {}, { tags: ["shop"], lang: "cs" });
    await headlessQuery(doc, {}, { tags: ["shop"], lang: "en" });
    await headlessQuery(doc, {});
    await headlessQuery(doc, {});
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(cacheKeys).toHaveLength(2);
  });
});

describe("jwtExpiry", () => {
  it("reads exp in ms and ignores opaque tokens", () => {
    expect(jwtExpiry(jwt(1_700_000_000))).toBe(1_700_000_000_000);
    expect(jwtExpiry("opaque")).toBeNull();
    expect(jwtExpiry("a.!!!.c")).toBeNull();
  });
});
