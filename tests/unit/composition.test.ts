import { describe, expect, it } from "vitest";
import { compositionBar } from "@/lib/domain/composition";

const sum = (p: { pct: number }[]) => p.reduce((a, b) => a + b.pct, 0);

describe("compositionBar", () => {
  it("keeps shares that already add up to 100", () => {
    expect(compositionBar([{ name: "Vlna", pct: 80 }, { name: "Polyamid", pct: 20 }])).toEqual([
      { name: "Vlna", pct: 80 },
      { name: "Polyamid", pct: 20 },
    ]);
  });
  it("fills the bar with a single material", () => {
    expect(compositionBar([{ name: "Len", pct: null }])).toEqual([{ name: "Len", pct: 100 }]);
  });
  it("scales to exactly 100", () => {
    const bar = compositionBar([{ name: "A", pct: 1 }, { name: "B", pct: 1 }, { name: "C", pct: 1 }])!;
    expect(sum(bar)).toBe(100);
    expect(compositionBar([{ name: "A", pct: 50 }, { name: "B", pct: 30 }])!.map((p) => p.pct)).toEqual([63, 37]);
  });
  it("draws nothing without shares", () => {
    expect(compositionBar([{ name: "A", pct: null }, { name: "B", pct: 40 }])).toBeNull();
    expect(compositionBar([])).toBeNull();
  });
});
