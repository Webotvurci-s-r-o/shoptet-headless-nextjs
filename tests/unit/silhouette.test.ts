import { describe, expect, it } from "vitest";
import { fitToCase } from "@/lib/domain/silhouette";

describe("fitToCase", () => {
  it("keeps a tall product (backpack) below the frame top with headroom", () => {
    const fit = fitToCase([0.315, 0.12, 0.685, 0.853]);
    const k = parseFloat(fit.imgWidth) / 100;
    const h = 0.853 - 0.12;
    // product top = foot + k*h of the case height; must leave the headroom
    expect(0.18 + k * h).toBeLessThanOrEqual(0.93 + 1e-6);
    expect(fit.baseline).toBeCloseTo(0.147, 3);
  });
  it("enlarges a small product but caps the width share", () => {
    const fit = fitToCase([0.35, 0.5, 0.65, 0.85]);
    expect(parseFloat(fit.imgWidth)).toBeLessThanOrEqual(150);
    expect(parseFloat(fit.imgWidth)).toBeGreaterThan(118);
  });
  it("falls back for a degenerate box", () => {
    expect(fitToCase([0, 0, 0, 0])).toEqual({ imgWidth: "118%", baseline: 0.15 });
  });
});
