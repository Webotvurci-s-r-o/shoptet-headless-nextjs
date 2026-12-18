import { describe, expect, it } from "vitest";
import {
  OVERFLOW_KEY,
  WindowLimiter,
  clientIp,
  clientKey,
  hasListingParams,
  ipKey,
  isCostlyRequest,
  limitsApply,
  requestCost,
} from "@/lib/access/rate-limit";

const MIN = 60_000;
const clock = () => {
  let t = 1_000_000;
  return { now: () => t, advance: (ms: number) => (t += ms) };
};

describe("rate limit", () => {
  it("wrong codes: 5 in 10 min, then blocked 15 min", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 5, windowMs: 10 * MIN, blockMs: 15 * MIN, now: c.now });
    for (let i = 0; i < 4; i++) l.hit("ip");
    expect(l.check("ip").allowed).toBe(true);
    l.hit("ip");
    expect(l.check("ip")).toEqual({ allowed: false, retryAfter: 15 * 60 });
    c.advance(14 * MIN);
    expect(l.check("ip").allowed).toBe(false);
    expect(l.check("other").allowed).toBe(true);
    c.advance(MIN);
    expect(l.check("ip").allowed).toBe(true);
  });

  it("a success resets the counter", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 5, windowMs: 10 * MIN, blockMs: 15 * MIN, now: c.now });
    for (let i = 0; i < 4; i++) l.hit("ip");
    l.reset("ip");
    for (let i = 0; i < 4; i++) l.hit("ip");
    expect(l.check("ip").allowed).toBe(true);
  });

  it("old failures fall out of the window", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 5, windowMs: 10 * MIN, blockMs: 15 * MIN, now: c.now });
    for (let i = 0; i < 4; i++) l.hit("ip");
    c.advance(10 * MIN);
    l.hit("ip");
    expect(l.check("ip").allowed).toBe(true);
  });

  it("actions: 60 per minute, the 61st is refused until the window ends", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 60, windowMs: MIN, now: c.now });
    for (let i = 0; i < 60; i++) expect(l.hit("ip").allowed).toBe(true);
    const over = l.hit("ip");
    expect(over.allowed).toBe(false);
    expect(over.retryAfter).toBe(60);
    c.advance(30_000);
    expect(l.hit("ip").retryAfter).toBe(30);
    c.advance(30_000);
    expect(l.hit("ip").allowed).toBe(true);
  });

  it("sweeps expired keys and caps the map size", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 3, windowMs: MIN, maxKeys: 100, now: c.now });
    for (let i = 0; i < 500; i++) l.hit(`ip${i}`);
    expect(l.size).toBeLessThanOrEqual(101); // 100 keys + the shared overflow bucket
    c.advance(MIN);
    l.hit("fresh");
    expect(l.size).toBe(1);
  });

  it("client IP: CF-Connecting-IP, then the first X-Forwarded-For, then local", () => {
    expect(clientIp(new Headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(clientIp(new Headers({ "x-forwarded-for": " 2.2.2.2, 3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers())).toBe("local");
  });
});

describe("costly requests (SEC-4)", () => {
  const q = (s: string) => new URLSearchParams(s).keys();

  it("listing parameters: fixed names and p.* parameters", () => {
    expect(hasListingParams(q("sort=price"))).toBe(true);
    expect(hasListingParams(q("p.velikost=m"))).toBe(true);
    expect(hasListingParams(q("utm_source=x&kapota=1"))).toBe(false);
  });

  it("uncached routes and filtered listings are costly", () => {
    for (const path of ["/api/cart/count/", "/checkout/", "/checkout", "/kosik/", "/vyhledavani/", "/e2e-add/"]) {
      expect(isCostlyRequest(path, q(""))).toBe(true);
    }
    expect(isCostlyRequest("/bundy-a-kabaty/", q("sort=price"))).toBe(true);
    expect(isCostlyRequest("/bundy-a-kabaty/", q("p.velikost=m"))).toBe(true);
  });

  it("static and ISR pages are not costly", () => {
    expect(isCostlyRequest("/", q("sort=price"))).toBe(false);
    expect(isCostlyRequest("/bundy-a-kabaty/", q(""))).toBe(false);
    expect(isCostlyRequest("/bundy-a-kabaty/vlneny-kabat/", q("kapota=1"))).toBe(false);
    expect(isCostlyRequest("/kosikx/", q(""))).toBe(false);
    expect(isCostlyRequest("/apix/", q(""))).toBe(false);
  });
});

describe("limits switch", () => {
  it("limits apply only to requests that came through Cloudflare (local e2e and prewarm are exempt)", () => {
    const local = new Headers({ "x-forwarded-for": "::1" });
    const cf = new Headers({ "cf-connecting-ip": "10.1.2.3" });
    expect(limitsApply({}, local)).toBe(false);
    expect(limitsApply({ E2E: "1" }, local)).toBe(false);
    expect(limitsApply({}, cf)).toBe(true);
    expect(limitsApply({ E2E: "1" }, cf)).toBe(true);
  });
});

describe("SEC-5A: full map, IPv6, weights", () => {
  it("a full map never resets live counters: new keys share the overflow bucket", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 3, windowMs: MIN, maxKeys: 10, now: c.now });
    for (let i = 0; i < 3; i++) l.hit("victim");
    expect(l.hit("victim").allowed).toBe(false);
    // Flood with fresh keys: before SEC-5A the oldest tenth (the blocked "victim") was evicted and its count reset.
    for (let i = 0; i < 1000; i++) l.hit(`flood${i}`);
    expect(l.hit("victim").allowed).toBe(false);
    expect(l.size).toBeLessThanOrEqual(11);
    // The flood keys beyond the cap share one bucket, which is exhausted.
    expect(l.check(OVERFLOW_KEY).allowed).toBe(false);
    expect(l.hit("another-new-key").allowed).toBe(false);
    // After the window everything expires and new keys get their own counters again.
    c.advance(MIN);
    expect(l.hit("another-new-key").allowed).toBe(true);
    expect(l.size).toBe(1);
  });

  it("weighted hits: the hit that crosses the limit passes, the next one is refused", () => {
    const c = clock();
    const l = new WindowLimiter({ limit: 10, windowMs: MIN, now: c.now });
    expect(l.hit("g", 4).allowed).toBe(true);
    expect(l.hit("g", 4).allowed).toBe(true);
    expect(l.hit("g", 4).allowed).toBe(true); // 8 -> 12
    expect(l.hit("g", 1).allowed).toBe(false);
  });

  it("IPv6 keys collapse to the /64 prefix, IPv4 (also mapped) stays", () => {
    expect(ipKey("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(ipKey("2001:0DB8:0001:0002::1")).toBe("2001:db8:1:2::/64");
    expect(ipKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipKey("[2001:db8:1:2::5]")).toBe("2001:db8:1:2::/64");
    expect(ipKey("fe80::1%en0")).toBe("fe80:0:0:0::/64");
    expect(ipKey("::1")).toBe("0:0:0:0::/64");
    expect(ipKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(ipKey("203.0.113.7")).toBe("203.0.113.7");
    expect(ipKey("local")).toBe("local");
    expect(ipKey("not:an:ip:::x")).toBe("not:an:ip:::x");
    const a = clientKey(new Headers({ "cf-connecting-ip": "2a00:1028:8380:1::1" }));
    const b = clientKey(new Headers({ "cf-connecting-ip": "2a00:1028:8380:1:ffff:ffff:ffff:ffff" }));
    expect(a).toBe(b);
  });

  it("request kinds and weights", () => {
    const q = (s = "") => new URLSearchParams(s);
    expect(requestCost("GET", "/obleceni/", q(), false)).toEqual({ kind: "plain", weight: 0 });
    expect(requestCost("GET", "/obleceni/", q("sort=price"), false)).toEqual({ kind: "costly", weight: 2 });
    expect(requestCost("GET", "/obleceni/", q("nacteno=3"), false)).toEqual({ kind: "costly", weight: 4 });
    expect(requestCost("GET", "/obleceni/", q("nacteno=999"), false)).toEqual({ kind: "costly", weight: 11 });
    expect(requestCost("GET", "/obleceni/", q("nacteno=-5"), false)).toEqual({ kind: "costly", weight: 2 });
    expect(requestCost("GET", "/vyhledavani/", q("q=len"), false)).toEqual({ kind: "costly", weight: 2 });
    expect(requestCost("GET", "/api/x", q(), false)).toEqual({ kind: "costly", weight: 1 });
    expect(requestCost("GET", "/kosik/", q(), false)).toEqual({ kind: "reserved", weight: 1 });
    expect(requestCost("GET", "/checkout/", q(), false)).toEqual({ kind: "reserved", weight: 1 });
    // Server actions: with the header, and plain form POSTs to pages (no JS) without it.
    expect(requestCost("POST", "/", q(), true).kind).toBe("action");
    expect(requestCost("POST", "/", q(), false).kind).toBe("action");
    expect(requestCost("post", "/kontakt/", q(), false).kind).toBe("action");
    // API POSTs (webhooks) are not actions.
    expect(requestCost("POST", "/api/revalidate/", q(), false).kind).toBe("costly");
  });
});
