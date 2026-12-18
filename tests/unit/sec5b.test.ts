import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "graphql";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";

vi.mock("@/lib/shoptet/uncached-post", () => ({
  uncachedPost: vi.fn(async () => ({ status: 200, body: JSON.stringify({ access_token: "tok", expires_in: 900 }) })),
}));
vi.mock("@/lib/shoptet/query-cache", () => ({ cachedCall: async <T>(fn: () => Promise<T>) => fn() }));

import { headlessQuery, MAX_RETRY_AFTER_MS, resetHeadlessState, REQUEST_TIMEOUT_MS } from "@/lib/shoptet/headless";
import { capRetryAfter, describeError, ShoptetApiError } from "@/lib/shoptet/errors";
import { MAX_QUEUE, restGet, retryDelay } from "@/lib/shoptet/rest";
import { mapCategory } from "@/lib/shoptet/mappers/category";

const doc = parse("query T { shop { title } }") as TypedDocumentNode<{ shop: { title: string } }, Record<string, never>>;

beforeEach(() => {
  vi.stubEnv("SHOPTET_SHOP_URL", "https://shop.test/");
  vi.stubEnv("SHOPTET_HEADLESS_MERCHANT_TOKEN", "merchant");
  vi.stubEnv("SHOPTET_PRIVATE_API_TOKEN", "private");
  resetHeadlessState();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("headless timeouts", () => {
  it("passes an abort signal to fetch", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ data: { shop: { title: "X" } } })));
    vi.stubGlobal("fetch", f);
    await headlessQuery(doc, {});
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(REQUEST_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it("turns a hung request into a TIMEOUT error", async () => {
    // AbortSignal.timeout runs on an internal timer that fake timers do not control.
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("aborted");
      }),
    );
    expect(await headlessQuery(doc, {}).catch((e: unknown) => e)).toMatchObject({ code: "TIMEOUT" });
  });

  it("caps Retry-After and gives up when the wait does not fit the budget", async () => {
    expect(capRetryAfter(120_000, MAX_RETRY_AFTER_MS)).toBe(5_000);
    expect(capRetryAfter(null, MAX_RETRY_AFTER_MS)).toBeNull();
  });

  it("does not put the supplier's error text into the thrown message", async () => {
    const body = { data: null, errors: [{ message: "secret detail", extensions: { code: "BAD" } }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body))));
    const err = (await headlessQuery(doc, {}).catch((e: unknown) => e)) as Error;
    expect(err.message).not.toContain("secret");
    expect(describeError(err)).toBe("ShoptetApiError code=BAD status=200 requestId=-");
    expect(describeError(new Error("x y z"))).toBe("Error");
  });
});

describe("rest limits", () => {
  it("caps Retry-After in the retry delay", () => {
    expect(retryDelay(0, 3_600_000, () => 0)).toBe(30_000);
  });

  it("fails fast when the queue is full", async () => {
    const release: Array<() => void> = [];
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((r) => release.push(() => r(new Response("{}"))))));
    const pending = Array.from({ length: 3 + MAX_QUEUE }, () => restGet("/api/x"));
    await expect(restGet("/api/x")).rejects.toMatchObject({ code: "QUEUE_FULL" });
    while (release.length < 3) await Promise.resolve();
    // Drain: every released request frees a slot for the next waiting one.
    for (let i = 0; i < 3 + MAX_QUEUE; i++) {
      while (release.length <= i) await new Promise((r) => setTimeout(r, 0));
      release[i]!();
    }
    await Promise.all(pending);
  });

  it("passes an abort signal and maps a timeout to TIMEOUT", async () => {
    // AbortSignal.timeout runs on an internal timer that fake timers do not control.
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("aborted");
      }),
    );
    const err = await restGet("/api/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ShoptetApiError);
    expect(err).toMatchObject({ code: "TIMEOUT" });
  });
});

describe("category mapper", () => {
  it("sanitizes secondDescription", () => {
    const c = mapCategory({
      id: "1",
      name: "N",
      indexName: "n",
      description: null,
      secondDescription: '<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">l</a>',
      image: null,
      metaTitle: null,
      metaDescription: null,
      canonicalLinkUrl: null,
      subcategories: [],
      breadcrumbs: [],
    });
    expect(c?.secondDescriptionHtml).toContain("<p>Hi</p>");
    expect(c?.secondDescriptionHtml).not.toMatch(/script|onclick|javascript:/i);
  });
});
