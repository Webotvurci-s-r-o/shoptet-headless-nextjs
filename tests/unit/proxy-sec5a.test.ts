import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { httpsTarget, proxy, trailingSlashTarget } from "@/proxy";

const BASE = "http://localhost:3000";
let ipSeq = 0;
/** A fresh client address per call, so per-IP limits from other tests do not interfere. */
const freshIp = () => `198.51.100.${++ipSeq % 250}`;

const req = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  proxy(new NextRequest(`${BASE}${path}`, { method: init.method ?? "GET", headers: init.headers }));

beforeEach(() => {
  vi.stubEnv("DEMO_ACCESS_CODE", "");
  vi.stubEnv("DEMO_NOINDEX", "1");
  vi.stubEnv("E2E", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("trailing slash (proxy instead of Next, SEC-5A)", () => {
  it("adds the slash to pages, drops it from files, leaves .well-known alone", () => {
    expect(trailingSlashTarget("/kosik")).toBe("/kosik/");
    expect(trailingSlashTarget("/en/obleceni")).toBe("/en/obleceni/");
    expect(trailingSlashTarget("/kosik/")).toBeNull();
    expect(trailingSlashTarget("/")).toBeNull();
    expect(trailingSlashTarget("/robots.txt")).toBeNull();
    expect(trailingSlashTarget("/robots.txt/")).toBe("/robots.txt");
    expect(trailingSlashTarget("/version/1.2.3/my-page")).toBe("/version/1.2.3/my-page/");
    expect(trailingSlashTarget("/.well-known/x")).toBeNull();
  });

  it("the 308 keeps the query and carries noindex", async () => {
    const res = await req("/kosik?x=1");
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).pathname + new URL(res.headers.get("location")!).search).toBe("/kosik/?x=1");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});

describe("image optimizer route", () => {
  it("passes through untouched with noindex", async () => {
    // With trailingSlash the optimizer URL is `/_next/image/?url=…`.
    for (const path of ["/_next/image/?url=%2Feditorial%2Fabout.webp&w=640&q=75", "/_next/image?url=x&w=640&q=75"]) {
      const res = await req(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(res.headers.get("x-middleware-rewrite")).toBeNull();
      expect(res.headers.get("x-middleware-next")).toBe("1");
      expect(res.headers.get("location")).toBeNull();
    }
  });

  it("has its own per-IP limit in production (600/min), skipped in e2e without Cloudflare", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const headers = { "cf-connecting-ip": "2001:db8:aa:1::1" };
    for (let i = 0; i < 600; i++) expect((await req(`/_next/image/?url=x&w=${i}`, { headers })).status).toBe(200);
    // Another address in the same /64 shares the quota.
    const over = await req("/_next/image?url=x&w=1", { headers: { "cf-connecting-ip": "2001:db8:aa:1::ffff" } });
    expect(over.status).toBe(429);
    expect(over.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    vi.stubEnv("E2E", "1");
    expect((await req("/_next/image?url=x&w=1")).status).toBe(200);
  });
});

describe("noindex extras", () => {
  it("sitemap.xml is a 404 while indexing is off", async () => {
    const res = await req("/sitemap.xml");
    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("cdn-cache-control")).toBe("no-store");
    vi.stubEnv("DEMO_NOINDEX", "");
    expect((await req("/sitemap.xml")).status).toBe(200);
  });

  it("file-like URLs that are not public files get CDN no-store (Cloudflare caches their 404)", async () => {
    vi.stubEnv("DEMO_NOINDEX", "");
    const missing = await req("/cs/x.png");
    expect(missing.headers.get("cdn-cache-control")).toBe("no-store");
    expect(missing.headers.get("cloudflare-cdn-cache-control")).toBe("no-store");
    for (const path of ["/robots.txt", "/editorial/about.webp", "/kosik/"]) {
      expect((await req(path)).headers.get("cdn-cache-control")).toBeNull();
    }
  });
});

describe("HTTPS redirect", () => {
  it("builds the target from the configured origin, never from X-Forwarded-Host", () => {
    const url = new URL("http://internal:3100/obleceni/?sort=price");
    expect(httpsTarget(url, "evil.example", "https://headless.example.com").href).toBe("https://headless.example.com/obleceni/?sort=price");
    // No public origin configured (local default): the Host header.
    expect(httpsTarget(url, "demo.test", "http://localhost:3000").href).toBe("https://demo.test/obleceni/?sort=price");
  });

  it("the proxy ignores X-Forwarded-Host", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const res = await req("/obleceni/", {
      headers: { "cf-connecting-ip": freshIp(), "x-forwarded-proto": "http", "x-forwarded-host": "evil.example", host: "localhost:3000" },
    });
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).host).not.toBe("evil.example");
    expect(res.headers.get("location")).toMatch(/^https:\/\//);
  });
});

describe("limits (production)", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "production"));

  it("form POSTs to pages without Next-Action count as actions: 60 per minute", async () => {
    const headers = { "cf-connecting-ip": "192.0.2.10" };
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) statuses.push((await req("/", { method: "POST", headers })).status);
    expect(statuses.slice(0, 60)).not.toContain(429);
    expect(statuses[60]).toBe(429);
  });

  it("costly requests share one global budget across all IPs (300 units/min)", async () => {
    // A filtered listing with nacteno=2 weighs 3 units; 100 different clients exhaust the shared bucket.
    let refused = 0;
    for (let i = 0; i < 101; i++) {
      const res = await req("/obleceni/?nacteno=2", { headers: { "cf-connecting-ip": `203.0.113.${i}` } });
      if (res.status === 429) refused++;
    }
    expect(refused).toBe(1);
    // Cart and checkout keep their own reserve.
    expect((await req("/kosik/", { headers: { "cf-connecting-ip": "203.0.113.200" } })).status).not.toBe(429);
  });
});
