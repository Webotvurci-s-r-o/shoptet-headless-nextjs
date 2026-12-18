import { beforeEach, describe, expect, it, vi } from "vitest";

const suggest = vi.fn();
vi.mock("@/lib/search", () => ({ getSearchProvider: () => ({ suggest }) }));

import { GET } from "@/app/api/search/suggest/route";

const call = (qs: string) => GET(new Request(`http://localhost/api/search/suggest${qs}`));

describe("GET /api/search/suggest", () => {
  beforeEach(() => {
    suggest.mockReset();
    suggest.mockResolvedValue({ products: [], categories: [] });
  });

  it("rejects a missing or too short q without calling the provider", async () => {
    for (const qs of ["", "?q=", "?q=a", "?q=%20a%20"]) {
      const res = await call(qs);
      expect(res.status).toBe(400);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    expect(suggest).not.toHaveBeenCalled();
  });

  it("returns suggestions with a public cache header", async () => {
    suggest.mockResolvedValue({ products: [{ name: "Mikina" }], categories: [] });
    const res = await call("?q=mik");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage=60");
    expect(await res.json()).toEqual({ products: [{ name: "Mikina" }], categories: [] });
    expect(suggest).toHaveBeenCalledWith("mik", { lang: "cs" });
  });

  it("truncates long queries and ignores unknown languages", async () => {
    await call(`?q=${"x".repeat(500)}&lang=xx`);
    const [q, opts] = suggest.mock.calls[0] as [string, { lang: string }];
    expect(q).toHaveLength(100);
    expect(opts.lang).toBe("cs");
  });

  it("answers 502 without leaking details when the provider fails", async () => {
    suggest.mockRejectedValue(new Error("secret token abc"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await call("?q=mik");
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});
