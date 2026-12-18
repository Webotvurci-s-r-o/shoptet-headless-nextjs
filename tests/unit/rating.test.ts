import { describe, expect, it } from "vitest";
import { reviewCountCs, starFills } from "@/lib/domain/rating";

describe("starFills", () => {
  it("fills 4.5 as four full and one half star", () => {
    expect(starFills(4.5)).toEqual([100, 100, 100, 100, 50]);
  });
  it("fills 4.3 partially in the fifth star", () => {
    expect(starFills(4.3)).toEqual([100, 100, 100, 100, 30]);
  });
  it("clamps out-of-range and invalid values", () => {
    expect(starFills(7)).toEqual([100, 100, 100, 100, 100]);
    expect(starFills(-1)).toEqual([0, 0, 0, 0, 0]);
    expect(starFills(Number.NaN)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("reviewCountCs", () => {
  it("declines recenze", () => {
    expect(reviewCountCs(1)).toBe("1 recenze");
    expect(reviewCountCs(2)).toBe("2 recenze");
    expect(reviewCountCs(4)).toBe("4 recenze");
    expect(reviewCountCs(5)).toBe("5 recenzí");
    expect(reviewCountCs(0)).toBe("0 recenzí");
  });
});
