import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  accessCodeFrom,
  accessConfigFrom,
  accessToken,
  cdnNoStore,
  decideAccess,
  decideGateForm,
  isExempt,
  isValidCookie,
  safeEqual,
  safeReturnPath,
  type GateConfig,
} from "@/lib/access/gate";

const CODE = "test123";
const CFG: GateConfig = { code: CODE, secret: "s3cr3t" };
const q = (s = "") => new URLSearchParams(s);
const decide = (pathname: string, extra: { search?: string; cookie?: string | null; method?: string; action?: boolean } = {}) =>
  decideAccess({ config: CFG, pathname, search: q(extra.search), cookie: extra.cookie ?? null, method: extra.method, action: extra.action });

describe("access gate", () => {
  it("is off without the env code", async () => {
    expect(accessCodeFrom({})).toBeNull();
    expect(accessCodeFrom({ DEMO_ACCESS_CODE: "  " })).toBeNull();
    expect(accessCodeFrom({ DEMO_ACCESS_CODE: " abc " })).toBe("abc");
    expect(accessConfigFrom({})).toBeNull();
    expect(await decideAccess({ config: null, pathname: "/kosik/", search: q(), cookie: null })).toEqual({ type: "pass" });
    expect(await decideAccess({ config: null, pathname: "/", search: q("kod=x"), cookie: null, action: true })).toEqual({ type: "pass" });
  });

  it("reads the secret, or derives it from the code with one warning", () => {
    expect(accessConfigFrom({ DEMO_ACCESS_CODE: "abc", DEMO_ACCESS_SECRET: " k " })).toEqual({ code: "abc", secret: "k" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const derived = accessConfigFrom({ DEMO_ACCESS_CODE: "abc" });
    accessConfigFrom({ DEMO_ACCESS_CODE: "abc" });
    expect(derived?.secret).toBeTruthy();
    expect(derived?.secret).not.toBe("abc");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("cookie is HMAC-SHA256(secret, v1:code)", async () => {
    const token = await accessToken(CFG);
    expect(token).toBe(createHmac("sha256", "s3cr3t").update(`v1:${CODE}`).digest("hex"));
    expect(token).not.toContain(CODE);
    expect(await isValidCookie(CFG, token)).toBe(true);
    expect(await isValidCookie({ ...CFG, secret: "other" }, token)).toBe(false);
    // The old plain SHA-256 cookie no longer works.
    expect(await isValidCookie(CFG, createHmac("sha256", "").update("").digest("hex"))).toBe(false);
    expect(await isValidCookie(CFG, CODE)).toBe(false);
    expect(await isValidCookie(CFG, undefined)).toBe(false);
  });

  it("safeEqual handles equal, different and unequal lengths", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });

  it("redirects visitors without cookie to the gate with a return path", async () => {
    expect(await decide("/panske/", { search: "page=2" })).toEqual({ type: "deny", redirectTo: `/pristup/?next=${encodeURIComponent("/panske/?page=2")}` });
    expect(await decide("/en/mens/", { cookie: "bad" })).toEqual({ type: "deny", redirectTo: `/en/access/?next=${encodeURIComponent("/en/mens/")}` });
  });

  it("lets a valid cookie through, server actions included", async () => {
    const cookie = await accessToken(CFG);
    expect((await decide("/kosik/", { cookie })).type).toBe("pass");
    expect((await decide("/kosik/", { cookie, method: "POST", action: true })).type).toBe("pass");
  });

  it("?kod grants on the right code and strips the parameter", async () => {
    expect(await decide("/panske/", { search: "kod=test123&page=2" })).toEqual({ type: "grant", redirectTo: "/panske/?page=2" });
    expect(await decide("/en/", { search: "kod=test123" })).toEqual({ type: "grant", redirectTo: "/en/" });
    expect(await decide("/pristup/", { search: "kod=test123" })).toEqual({ type: "grant", redirectTo: "/" });
  });

  it("?kod never redirects off-site", async () => {
    for (const p of ["//evil.com/", "//evil.com", "/\\evil.com/"]) {
      expect(await decide(p, { search: "kod=test123" }), p).toEqual({ type: "grant", redirectTo: "/" });
      expect(await decide(p, { search: "kod=wrong" }), p).toEqual({ type: "deny", redirectTo: `/pristup/?error=1&next=${encodeURIComponent("/")}` });
    }
  });

  it("?kod with a wrong code goes to the gate with an error", async () => {
    expect(await decide("/panske/", { search: "kod=wrong" })).toEqual({ type: "deny", redirectTo: `/pristup/?error=1&next=${encodeURIComponent("/panske/")}` });
  });

  it("CDN no-store applies to everything except GET/HEAD of public static files", () => {
    for (const p of ["/_next/static/a.js", "/favicon.ico", "/robots.txt", "/icon-512.png", "/editorial/hero/a-1.avif"]) {
      expect(cdnNoStore(p, "GET"), p).toBe(false);
      expect(cdnNoStore(p, "HEAD"), p).toBe(false);
      expect(cdnNoStore(p, "POST"), p).toBe(true);
    }
    for (const p of ["/", "/cs/x.png", "/x.png", "/en/x.png", "/panske/", "/pristup/", "/en/access/", "/api/cart", "/editorial/a.html"]) {
      expect(cdnNoStore(p, "GET"), p).toBe(true);
    }
  });

  it("exempts only internals, the listed public files and the gate page", async () => {
    for (const p of ["/_next/static/a.js", "/favicon.ico", "/icon.svg", "/apple-icon.png", "/manifest.webmanifest", "/robots.txt", "/sitemap.xml", "/icon-512.png", "/editorial/a-1.jpg", "/editorial/hero/hero-odevy-wide-2048.avif", "/pristup/", "/en/access/"]) {
      expect(isExempt(p), p).toBe(true);
      expect((await decide(p)).type, p).toBe("pass");
    }
    for (const p of ["/api/cart", "/api/revalidate", "/api/revalidate/", "/", "/cs/x.png", "/x.png", "/en/x.png", "/_nextx/a/", "/_next", "/editorial/../x.jpg", "/editorial/a/b/c.jpg", "/editorial/a.html"]) {
      expect(isExempt(p), p).toBe(false);
      expect((await decide(p)).type, p).toBe("deny");
    }
  });

  it("blocks server actions and other writes without the cookie on every path", async () => {
    for (const p of ["/cs/x.png", "/_nextx/a/", "/", "/kosik/", "/favicon.ico", "/editorial/a.jpg", "/pristup/", "/en/access/", "/api/revalidate/"]) {
      expect(await decide(p, { method: "POST", action: true }), p).toEqual({ type: "block" });
      expect(await decide(p, { method: "POST", action: true, cookie: "bad" }), p).toEqual({ type: "block" });
      expect(await decide(p, { method: "POST" }), p).toEqual({ type: "block" });
    }
    expect(await decide("/", { method: "PUT" })).toEqual({ type: "block" });
    expect((await decide("/", { method: "HEAD" })).type).toBe("deny");
  });

  it("gate form: right code grants to a safe path, wrong code returns with an error", async () => {
    expect(await decideGateForm(CFG, "/pristup/", { code: " test123 ", next: "/kosik/" })).toEqual({ type: "grant", redirectTo: "/kosik/" });
    expect(await decideGateForm(CFG, "/pristup/", { code: CODE, next: "//evil.com/" })).toEqual({ type: "grant", redirectTo: "/" });
    expect(await decideGateForm(CFG, "/en/access/", { code: "nope", next: "/en/" })).toEqual({ type: "deny", redirectTo: `/en/access/?error=1&next=${encodeURIComponent("/en/")}` });
    expect((await decideGateForm(CFG, "/pristup/", {})).type).toBe("deny");
  });

  it("only returns same-site relative paths", () => {
    expect(safeReturnPath("/panske/?a=1")).toBe("/panske/?a=1");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "evil", "", null, undefined, "/a\nb", "/pristup/", "/en/access/?x=1"]) {
      expect(safeReturnPath(bad), String(bad)).toBe("/");
    }
  });
});
