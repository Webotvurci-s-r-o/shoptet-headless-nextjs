import { describe, expect, it, vi } from "vitest";

// One server render = one memoized call, as React's `cache` does inside an RSC request.
vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return {
    ...actual,
    cache: <T,>(fn: () => T) => {
      let v: T | undefined;
      return () => (v ??= fn());
    },
  };
});

describe("claimMorph", () => {
  it("names only the first card of a product in one render", async () => {
    const { claimMorph } = await import("@/components/product/morph-claim");
    expect(claimMorph("/odevy/tricko/")).toBe(true);
    expect(claimMorph("/odevy/kalhoty/")).toBe(true);
    expect(claimMorph("/odevy/tricko/")).toBe(false);
  });
});

describe("reserveMorph", () => {
  it("leaves paths already named on the page unnamed in this render", async () => {
    const { claimMorph, reserveMorph } = await import("@/components/product/morph-claim");
    reserveMorph(["/doma/lampa/"]);
    expect(claimMorph("/doma/lampa/")).toBe(false);
    expect(claimMorph("/doma/svicka/")).toBe(true);
  });
});

describe("planMorph", () => {
  it("names the first card of a product in page order, whatever order the sections render in", async () => {
    const { claimMorph, planMorph } = await import("@/components/product/morph-claim");
    const [strip, rail, sale] = planMorph([[{ path: "/plan/povlak/" }, { path: "/plan/deka/" }], [{ path: "/plan/povlak/" }, { path: "/plan/vaza/" }], []]);
    expect([...strip]).toEqual(["/plan/povlak/", "/plan/deka/"]);
    expect([...rail]).toEqual(["/plan/vaza/"]);
    expect(sale.size).toBe(0);
    // A section rendered later without a plan does not take a planned name.
    expect(claimMorph("/plan/povlak/")).toBe(false);
  });
});
