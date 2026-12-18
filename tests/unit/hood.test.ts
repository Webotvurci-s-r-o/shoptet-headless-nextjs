import { afterEach, describe, expect, it, vi } from "vitest";
import { parse } from "graphql";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { beginHoodCall, hoodSettled, mutationSummary, traceCall, withHoodTrace } from "@/lib/hood/collect";
import {
  actionPayload,
  blockSources,
  budgetBand,
  buildPayload,
  mergePayloads,
  restOperationName,
  safeOperationName,
  safeTags,
  scriptJson,
  summarize,
  toEntry,
} from "@/lib/hood/payload";
import { rateVital } from "@/lib/hood/vitals";
import { headlessQuery, resetHeadlessState } from "@/lib/shoptet/headless";
import { restGet } from "@/lib/shoptet/rest";
import { uncachedPost } from "@/lib/shoptet/uncached-post";

vi.mock("@/lib/shoptet/uncached-post", () => ({ uncachedPost: vi.fn() }));
// unstable_cache needs Next's incremental cache; in unit tests every call is a miss.
vi.mock("@/lib/shoptet/query-cache", () => ({
  cachedCall: <T>(fn: () => Promise<T>) => fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("budget band", () => {
  it("publishes only coarse bands", () => {
    expect(budgetBand(8_000_000)).toBe("high");
    expect(budgetBand(4_000_000)).toBe("mid");
    expect(budgetBand(810_000)).toBe("mid");
    expect(budgetBand(100_000)).toBe("low");
    expect(budgetBand(undefined)).toBeNull();
    expect(toEntry(1, { name: "X", kind: "headless", remaining: 7_654_321, ms: 1 }).remaining).toBe("high");
  });
});

describe("sanitizing", () => {
  it("keeps GraphQL operation names, rejects anything else", () => {
    expect(safeOperationName("ProductDetail")).toBe("ProductDetail");
    expect(safeOperationName("query { cart(id: \"abc\") }")).toBe("anonymous");
    expect(safeOperationName("Bearer eyJhbGciOi.x.y")).toBe("anonymous");
  });

  it("turns REST paths into templates without ids or query strings", () => {
    expect(restOperationName("get", "/api/products/ABC-123?include=variantParameters&token=x")).toBe(
      "GET /api/products/:id",
    );
    expect(restOperationName("POST", "/api/newsletter/email@example.com")).toBe("POST /api/newsletter/:id");
    expect(restOperationName("GET", "/api/products?page=2")).toBe("GET /api/products");
  });

  it("keeps only tag-shaped strings and caps them", () => {
    expect(safeTags(["menu", "product:kos-01", "product:kos-01", "<script>", "a b"])).toEqual(["menu", "product:kos-01"]);
    expect(safeTags(Array.from({ length: 20 }, (_, i) => `product:p${i}`))).toHaveLength(8);
  });

  it("escapes JSON for a script element", () => {
    const out = scriptJson({ name: "</script><script>alert(1)</script>& " });
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(out).not.toContain(" ");
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script>& " });
  });
});

describe("entries and totals", () => {
  it("classifies hit and miss by time, never for uncacheable or failed calls", () => {
    expect(toEntry(1, { name: "Menu", kind: "headless", ms: 2, cost: 40 }).cache).toBe("hit");
    expect(toEntry(1, { name: "Menu", kind: "headless", ms: 80, cost: 40 }).cache).toBe("miss");
    expect(toEntry(1, { name: "Cart", kind: "headless", ms: 1, cacheable: false }).cache).toBe("miss");
    expect(toEntry(1, { name: "Menu", kind: "headless", ms: 1, error: true }).cache).toBe("miss");
    expect(toEntry(1, { name: "Menu", kind: "headless", ms: 1, cost: "12" }).cost).toBeNull();
  });

  it("trusts a known cache outcome over the timing guess", () => {
    expect(toEntry(1, { name: "Menu", kind: "headless", ms: 40, cost: 562, hit: true })).toMatchObject({ cache: "hit", cost: 562 });
    expect(toEntry(1, { name: "Menu", kind: "headless", ms: 1, cost: 562, hit: false }).cache).toBe("miss");
  });

  it("sums costs and spent points (misses only)", () => {
    const entries = [
      toEntry(1, { name: "A", kind: "headless", ms: 1, cost: 100 }),
      toEntry(2, { name: "B", kind: "headless", ms: 120, cost: 250 }),
      toEntry(3, { name: "GET /api/products", kind: "rest", ms: 300, cacheable: false }),
    ];
    expect(summarize(entries)).toEqual({ count: 3, cost: 350, spent: 250, ms: 421, hits: 1 });
  });

  it("builds a payload with the union of tags", () => {
    const entries = [
      toEntry(1, { name: "A", kind: "headless", ms: 1, tags: ["menu"] }),
      toEntry(2, { name: "B", kind: "headless", ms: 1, tags: ["menu", "product:x"] }),
    ];
    const p = buildPayload(entries, {
      scope: "page",
      renderId: "r1",
      generatedAt: new Date("2026-12-11T10:00:00Z"),
      mode: "isr",
      revalidate: 3600,
    });
    expect(p.tags).toEqual(["menu", "product:x"]);
    expect(p.generatedAt).toBe("2026-12-11T10:00:00.000Z");
    expect(p.totals.count).toBe(2);
  });
});

describe("collector", () => {
  it("records calls inside a trace scope and summarizes a mutation", async () => {
    const { result, entries } = await withHoodTrace(async () => {
      beginHoodCall()({ name: "CartCreate", kind: "headless", ms: 40, cost: 10, cacheable: false });
      const end = beginHoodCall();
      end({ name: "CartProductAdd", kind: "headless", ms: 60, cost: 30, cacheable: false });
      end({ name: "Twice", kind: "headless", ms: 1 }); // second call of the same recorder is ignored
      return "ok";
    });
    expect(result).toBe("ok");
    expect(entries.map((e) => [e.seq, e.name])).toEqual([
      [1, "CartCreate"],
      [2, "CartProductAdd"],
    ]);
    expect(mutationSummary(entries)).toEqual({ name: "CartProductAdd", cost: 40, ms: 100, calls: 2 });
    expect(mutationSummary([])).toBeNull();
  });

  it("traces a failing call as an error and rethrows", async () => {
    const { entries } = await withHoodTrace(async () => {
      await expect(
        traceCall({ name: "LocalSearch", kind: "search" }, () => Promise.reject(new Error("x"))),
      ).rejects.toThrow("x");
    });
    expect(entries[0]).toMatchObject({ name: "LocalSearch", kind: "search", error: true });
  });

  it("waits until in-flight calls finish", async () => {
    const { entries } = await withHoodTrace(async () => {
      const end = beginHoodCall();
      setTimeout(() => end({ name: "Slow", kind: "headless", ms: 30 }), 30);
      await hoodSettled(undefined, { tickMs: 2, quietTicks: 3, maxMs: 1000 });
    });
    expect(entries).toHaveLength(1);
  });

  it("logs the headless client without variables or tokens", async () => {
    vi.stubEnv("SHOPTET_SHOP_URL", "https://shop.test/");
    vi.stubEnv("SHOPTET_HEADLESS_MERCHANT_TOKEN", "merchant-secret");
    vi.stubEnv("SHOPTET_PRIVATE_API_TOKEN", "private-secret");
    resetHeadlessState();
    vi.mocked(uncachedPost).mockResolvedValue({
      status: 200,
      body: JSON.stringify({ access_token: "access-secret", expires_in: 900 }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        String(url).includes("api.myshoptet.com")
          ? new Response(JSON.stringify({ data: [] }), { status: 200 })
          : new Response(
              JSON.stringify({
                data: { cart: { id: "x" } },
                extensions: { cost: { queryCost: 123, budget: { remaining: 7000000 } } },
              }),
              { status: 200 },
            ),
      ),
    );
    const doc = parse("query CartRead($cartId: ID!) { cart(id: $cartId) { id } }") as TypedDocumentNode<
      { cart: { id: string } },
      { cartId: string }
    >;
    const { entries } = await withHoodTrace(async () => {
      await headlessQuery(doc, { cartId: "cart-secret-id" });
      await headlessQuery(doc, { cartId: "cart-secret-id" }, { tags: ["menu"], revalidate: 60 });
      await restGet("/api/products/SECRET-CODE?include=variantParameters");
    });
    expect(entries.map((e) => e.name)).toEqual(["CartRead", "CartRead", "GET /api/products/:id"]);
    expect(entries[0]).toMatchObject({ kind: "headless", cost: 123, remaining: "high", cache: "miss", revalidate: null });
    expect(entries[1]).toMatchObject({ tags: ["menu"], revalidate: 60 });
    const json = JSON.stringify(entries);
    for (const secret of ["cart-secret-id", "access-secret", "merchant-secret", "private-secret", "SECRET-CODE"]) {
      expect(json).not.toContain(secret);
    }
  });
});

describe("client merge", () => {
  const payload = (scope: "page" | "layout", renderId: string, names: Array<[number, string]>) =>
    scriptJson(
      buildPayload(
        names.map(([seq, name]) => toEntry(seq, { name, kind: "headless", ms: 50, cost: 10 })),
        { scope, renderId, generatedAt: new Date(0), mode: "isr", revalidate: 3600 },
      ),
    );

  it("joins layout and page of one render without duplicates", () => {
    const merged = mergePayloads([
      payload("layout", "r1", [[1, "Menu"]]),
      payload("page", "r1", [
        [1, "Menu"],
        [2, "ProductDetail"],
      ]),
    ]);
    expect(merged?.entries.map((e) => e.name)).toEqual(["Menu", "ProductDetail"]);
    expect(merged?.totals.cost).toBe(20);
  });

  it("ignores a stale layout after a soft navigation and broken scripts", () => {
    const merged = mergePayloads(["{oops", payload("layout", "r1", [[1, "Menu"]]), payload("page", "r2", [[1, "Category"]])]);
    expect(merged?.entries.map((e) => e.name)).toEqual(["Category"]);
    expect(mergePayloads([])).toBeNull();
  });

  it("joins Rentgen block sources with entries", () => {
    const entries = [toEntry(1, { name: "ProductDetail", kind: "headless", ms: 50, cost: 300 })];
    const out = blockSources("headless:ProductDetail, rest:GET /api/products/:id,static", entries);
    expect(out.map((s) => [s.kind, s.name, s.entries.length])).toEqual([
      ["headless", "ProductDetail", 1],
      ["rest", "GET /api/products/:id", 0],
      ["static", "", 0],
    ]);
  });

  it("rates vitals by Google thresholds", () => {
    expect(rateVital("LCP", 2000)).toBe("good");
    expect(rateVital("LCP", 3000)).toBe("needs-improvement");
    expect(rateVital("CLS", 0.3)).toBe("poor");
    expect(rateVital("INP", 200)).toBe("good");
  });
});

describe("panel grouping and Rentgen labels", () => {
  const entry = (seq: number, name: string, cost: number | null, ms: number, kind: "headless" | "rest" = "headless") =>
    toEntry(seq, { name, kind, cost, remaining: null, ms, cacheable: true, tags: [], revalidate: 3600 });

  it("groups calls of one operation with summed cost and time", async () => {
    const { groupEntries } = await import("@/lib/hood/group");
    const groups = groupEntries([
      entry(1, "CategoryProducts", 100, 30),
      entry(2, "Menu", 20, 2),
      entry(3, "CategoryProducts", 150, 40),
    ]);
    expect(groups.map((g) => g.name)).toEqual(["CategoryProducts", "Menu"]);
    expect(groups[0]).toMatchObject({ cost: 250, ms: 70, allHits: false });
    expect(groups[0]!.entries).toHaveLength(2);
    expect(groups[1]).toMatchObject({ allHits: true });
  });

  it("labels a block with source, cost and mode; no matching call means static", async () => {
    const { blockLabel } = await import("@/lib/hood/xray");
    const payload = buildPayload([entry(1, "ProductDetail", 562, 40), entry(2, "GET /api/products/:id", null, 80, "rest")], {
      scope: "page",
      renderId: "r",
      generatedAt: new Date(),
      mode: "isr",
      revalidate: 3600,
    });
    expect(blockLabel("headless:ProductDetail", payload)).toEqual({ kind: "headless", text: "Headless, ProductDetail, 562 b, ISR 1 h" });
    expect(blockLabel("rest:GET /api/products/:id", payload).text).toBe("REST, varianty, ISR 1 h");
    expect(blockLabel("headless:Nothing", payload)).toEqual({ kind: "static", text: "statické" });
  });
});

describe("actionPayload", () => {
  it("describes a server action render as dynamic with its own totals and a fresh id", () => {
    const entries = [
      toEntry(1, { name: "CategoryProducts", kind: "headless", cost: 120, ms: 80, tags: ["category:odevy"], revalidate: 300 }),
      toEntry(2, { name: "CategoryFilters", kind: "headless", cost: 30, ms: 2, hit: true, revalidate: 300 }),
    ];
    const p = actionPayload(entries, "abc12345", new Date("2026-01-01T10:00:00Z"));
    expect(p).toMatchObject({ v: 1, scope: "page", mode: "dynamic", revalidate: null, renderId: "abc12345", generatedAt: "2026-01-01T10:00:00.000Z" });
    expect(p.totals).toMatchObject({ count: 2, cost: 150, spent: 120, hits: 1 });
    expect(p.tags).toEqual(["category:odevy"]);
  });
});
