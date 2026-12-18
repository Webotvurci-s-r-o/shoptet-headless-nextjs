import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restGet, retryDelay } from "@/lib/shoptet/rest";

beforeEach(() => {
  vi.stubEnv("SHOPTET_SHOP_URL", "https://shop.test/");
  vi.stubEnv("SHOPTET_HEADLESS_MERCHANT_TOKEN", "merchant");
  vi.stubEnv("SHOPTET_PRIVATE_API_TOKEN", "private");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("restGet", () => {
  it("sends token and content type headers", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: 1 })));
    vi.stubGlobal("fetch", f);
    await expect(restGet<{ ok: number }>("/api/eshop")).resolves.toEqual({ ok: 1 });
    expect(f.mock.calls[0]![0]).toBe("https://api.myshoptet.com/api/eshop");
    expect(f.mock.calls[0]![1].headers).toMatchObject({
      "Shoptet-Private-API-Token": "private",
      "Content-Type": "application/vnd.shoptet.v1.0",
    });
  });

  it("limits concurrency to 3", async () => {
    let running = 0;
    let peak = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 10));
        running--;
        return new Response("{}");
      }),
    );
    await Promise.all(Array.from({ length: 10 }, () => restGet("/api/x")));
    expect(peak).toBe(3);
  });

  it("computes backoff with Retry-After floor, cap and jitter", () => {
    expect(retryDelay(0, null, () => 0)).toBe(1000);
    expect(retryDelay(2, null, () => 0)).toBe(4000);
    expect(retryDelay(1, 10_000, () => 0)).toBe(10_000);
    expect(retryDelay(20, null, () => 0)).toBe(30_000);
    expect(retryDelay(0, null, () => 0.5)).toBe(1500);
  });

  it("gives up with HTTP_429 after the retry limit", async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockImplementation(async () => new Response("", { status: 429 }));
    vi.stubGlobal("fetch", f);
    const result = restGet("/api/x").catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await result).toMatchObject({ code: "HTTP_429" });
    expect(f).toHaveBeenCalledTimes(9);
    vi.useRealTimers();
  });

  it("retries 429 after Retry-After", async () => {
    vi.useFakeTimers();
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429, headers: { "Retry-After": "0" } }))
      .mockResolvedValueOnce(new Response("{}"));
    vi.stubGlobal("fetch", f);
    const p = restGet("/api/x");
    await vi.runAllTimersAsync();
    await p;
    expect(f).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("throws ShoptetApiError on other failures and frees the slot", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
    for (let i = 0; i < 5; i++) {
      await expect(restGet("/api/x")).rejects.toMatchObject({ code: "HTTP_500" });
    }
  });
});
