import { describe, expect, it } from "vitest";
import { highlight } from "@/lib/search/highlight";

describe("highlight", () => {
  it("marks word-start matches ignoring diacritics and case", () => {
    expect(highlight("Černá Mikina", "cerna")).toEqual([
      { text: "Černá", match: true },
      { text: " Mikina", match: false },
    ]);
  });

  it("does not mark mid-word matches", () => {
    expect(highlight("Merino", "rin")).toEqual([{ text: "Merino", match: false }]);
  });

  it("handles several terms and empty queries", () => {
    expect(highlight("Hrnek merino", "mer hr").filter((s) => s.match).map((s) => s.text)).toEqual(["Hr", "mer"]);
    expect(highlight("Hrnek", " ")).toEqual([{ text: "Hrnek", match: false }]);
  });
});

describe("highlight with inflected forms", () => {
  it("marks lněná for the query len", () => {
    expect(highlight("Lněná košile", "len").filter((s) => s.match).map((s) => s.text)).toEqual(["Lněná"]);
  });
});
