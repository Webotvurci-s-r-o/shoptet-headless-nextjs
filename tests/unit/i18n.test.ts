import { describe, expect, it } from "vitest";
import { cs } from "@/i18n/cs";

describe("cs dictionary", () => {
  it("has a home title", () => {
    expect(cs.home.title.length).toBeGreaterThan(0);
  });
});
