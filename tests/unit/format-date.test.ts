import { describe, expect, it } from "vitest";
import { formatDate } from "@/lib/content/format";

describe("formatDate", () => {
  it("follows the page language", () => {
    expect(formatDate("2026-12-10T10:00:00+01:00")).toBe("10. prosince 2026");
    expect(formatDate("2026-12-10T10:00:00+01:00", "en")).toBe("10 December 2026");
    expect(formatDate("nope", "en")).toBe("");
  });
});
