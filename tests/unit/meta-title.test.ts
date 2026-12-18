import { describe, expect, it } from "vitest";
import { cleanMetaTitle } from "@/lib/shoptet/mappers/common";

describe("cleanMetaTitle", () => {
  it("strips the Shoptet shop name suffix", () => {
    expect(cleanMetaTitle("Trika a košile - Webotvůrci PREMIUM")).toBe("Trika a košile");
  });
  it("keeps other titles and handles empties", () => {
    expect(cleanMetaTitle("Doprava a platba")).toBe("Doprava a platba");
    expect(cleanMetaTitle(null)).toBeNull();
    expect(cleanMetaTitle("")).toBeNull();
  });
});
