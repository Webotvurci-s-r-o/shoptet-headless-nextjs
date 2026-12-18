import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import { ROBOTS_DISALLOW } from "@/config/site";
import { demoNoindexFrom, noindexFrom } from "@/lib/access/gate";
import { proxy } from "@/proxy";

afterEach(() => vi.unstubAllEnvs());

describe("noindexFrom", () => {
  it("accepts 1 and true only", () => {
    expect(demoNoindexFrom({ DEMO_NOINDEX: "1" })).toBe(true);
    expect(demoNoindexFrom({ DEMO_NOINDEX: " TRUE " })).toBe(true);
    for (const v of ["", "0", "false", "yes", undefined]) expect(demoNoindexFrom({ DEMO_NOINDEX: v })).toBe(false);
  });
  it("is on with the gate or the flag", () => {
    expect(noindexFrom({})).toBe(false);
    expect(noindexFrom({ DEMO_ACCESS_CODE: "abc" })).toBe(true);
    expect(noindexFrom({ DEMO_NOINDEX: "1" })).toBe(true);
  });
});

describe("proxy X-Robots-Tag", () => {
  const get = (path: string) => proxy(new NextRequest(`http://localhost:3000${path}`));
  it("is set without the gate when DEMO_NOINDEX=1, with no CDN no-store", async () => {
    vi.stubEnv("DEMO_ACCESS_CODE", "");
    vi.stubEnv("DEMO_NOINDEX", "1");
    for (const path of ["/", "/cs/kontakt/", "/api/x"]) {
      const res = await get(path);
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      expect(res.headers.get("cdn-cache-control")).toBeNull();
    }
  });
  it("is absent without gate and flag", async () => {
    vi.stubEnv("DEMO_ACCESS_CODE", "");
    vi.stubEnv("DEMO_NOINDEX", "");
    expect((await get("/")).headers.get("x-robots-tag")).toBeNull();
  });
});

describe("robots", () => {
  it("gate on: disallow everything", () => {
    vi.stubEnv("DEMO_ACCESS_CODE", "abc");
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
  it("DEMO_NOINDEX without gate: crawlable, no sitemap", () => {
    vi.stubEnv("DEMO_ACCESS_CODE", "");
    vi.stubEnv("DEMO_NOINDEX", "1");
    const r = robots();
    expect(r.sitemap).toBeUndefined();
    expect(r.rules).toEqual({ userAgent: "*", allow: "/", disallow: [...ROBOTS_DISALLOW] });
  });
  it("neither: sitemap present", () => {
    vi.stubEnv("DEMO_ACCESS_CODE", "");
    vi.stubEnv("DEMO_NOINDEX", "");
    expect(robots().sitemap).toContain("/sitemap.xml");
  });
});
