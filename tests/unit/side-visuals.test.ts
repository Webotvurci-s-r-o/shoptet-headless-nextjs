import { describe, expect, it } from "vitest";
import { pickQuote } from "@/lib/content/side-visuals";
import type { ProductReview } from "@/lib/domain/product";

const review = (id: string, score: number, text: string | null): ProductReview => ({ id, author: "A", text, score, createdAt: "2026-01-01" });
const long = "Kabát sedí přesně a vlna je hustá, nosím ho každý den.";

describe("pull quote", () => {
  it("picks a real, positive review", () => {
    expect(pickQuote([review("1", 4, long), review("2", 5, long)])?.id).toBe("2");
  });
  it("skips short, low and empty reviews", () => {
    expect(pickQuote([review("1", 5, "super"), review("2", 2, long), review("3", 5, null)])).toBeNull();
  });
});
