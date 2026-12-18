import { describe, expect, it } from "vitest";
import { interleave } from "@/lib/domain/home";

describe("interleave", () => {
  it("takes items round-robin, skips duplicates and stops at the limit", () => {
    const out = interleave(
      [
        ["a1", "a2", "a3"],
        ["b1", "a1"],
        ["c1"],
      ],
      5,
      (s) => s,
    );
    expect(out).toEqual(["a1", "b1", "c1", "a2", "a3"]);
  });

  it("returns fewer items when the lists run out", () => {
    expect(interleave([["x"], []], 4, (s) => s)).toEqual(["x"]);
  });
});
