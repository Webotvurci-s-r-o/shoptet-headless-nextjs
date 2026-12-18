import { describe, expect, it } from "vitest";
import { hoodFor } from "@/i18n/hood";
import { countEntries, hoodSummary, payloadSummary } from "@/lib/hood/summary";
import type { HoodPayload } from "@/lib/hood/types";

const cs = hoodFor("cs");
const en = hoodFor("en");

describe("hoodSummary dynamic", () => {
  it("cs: live calls, cache hits and local work are separate, visit cost is points spent", () => {
    const c = { live: 0, cached: 5, local: 1 };
    expect(hoodSummary(cs, "dynamic", c, 2451, 0).full).toBe("5 dotazů z cache, 1 lokální hledání, tato návštěva 0 b.");
    expect(hoodSummary(cs, "dynamic", c, 2451, 0).short).toBe("5 z cache, 1 lokálně, 0 b.");
    expect(hoodSummary(cs, "dynamic", c, 2451, 0).calls).toBe(0);
  });
  it("cs: live calls come first, only for misses", () => {
    const s = hoodSummary(cs, "dynamic", { live: 2, cached: 1, local: 0 }, 900, 300);
    expect(s.full).toBe("2 volání API při této návštěvě, 1 dotaz z cache, tato návštěva 300 b.");
    expect(s.short).toBe("2 volání, 1 z cache, 300 b.");
    expect(s.calls).toBe(2);
  });
  it("cs: no entries at all", () => {
    expect(hoodSummary(cs, "dynamic", { live: 0, cached: 0, local: 0 }, 0, 0).full).toBe("0 volání API při této návštěvě, tato návštěva 0 b.");
  });
  it("en: pluralises", () => {
    expect(hoodSummary(en, "dynamic", { live: 1, cached: 5, local: 2 }, 100, 10).full).toBe(
      "1 API call on this visit, 5 queries from cache, 2 local searches, this visit 10 pts",
    );
    expect(hoodSummary(en, "dynamic", { live: 0, cached: 1, local: 1 }, 0, 0).short).toBe("1 cached, 1 local, 0 pts");
  });
});

describe("hoodSummary static/isr", () => {
  it.each(["static", "isr"] as const)("%s: 0 calls on this visit, cost when generated", (mode) => {
    const c = { live: 5, cached: 0, local: 0 };
    const cz = hoodSummary(cs, mode, c, 1755, 0);
    expect(cz.calls).toBe(0);
    expect(cz.full).toBe("0 volání API při této návštěvě, 1755 b. při generování");
    expect(cz.short).toBe("0 volání, 1755 b. při generování");
    expect(hoodSummary(en, mode, c, 10, 0).full).toBe("0 API calls on this visit, 10 pts when generated");
  });
});

describe("payloadSummary", () => {
  const entry = (kind: string, cache: string) => ({ kind, cache });
  it("counts entries by kind and cache, uses spent and the formatter", () => {
    const entries = [entry("headless", "hit"), entry("headless", "hit"), entry("rest", "miss"), entry("search", "miss")];
    const p = { mode: "dynamic", entries, totals: { cost: 1755, spent: 1200 } } as unknown as HoodPayload;
    expect(countEntries(p.entries)).toEqual({ live: 1, cached: 2, local: 1 });
    const s = payloadSummary(cs, p, (n) => n.toLocaleString("en-US"));
    expect(s.calls).toBe(1);
    expect(s.full).toBe("1 volání API při této návštěvě, 2 dotazy z cache, 1 lokální hledání, tato návštěva 1,200 b.");
  });
  it("counts Revelor search calls as remote API calls, not local work", () => {
    const e = (name: string, cache: "hit" | "miss") => ({ seq: 1, name, kind: "search" as const, cost: null, remaining: null, ms: 1, cache, tags: [], revalidate: null });
    expect(countEntries([e("LocalSearch", "miss"), e("Revelor", "miss"), e("Revelor", "hit")])).toEqual({ live: 1, cached: 1, local: 1 });
  });
});
