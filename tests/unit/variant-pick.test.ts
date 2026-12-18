import { describe, expect, it } from "vitest";
import { cs } from "@/i18n/cs";
import { en } from "@/i18n/en";
import { guessPickKind, pickKindOf, pickLabels } from "@/lib/domain/variant-pick";

describe("variant pick labels", () => {
  it("derives the kind from the parameter name", () => {
    expect(pickKindOf("Velikost")).toBe("size");
    expect(pickKindOf("Size")).toBe("size");
    expect(pickKindOf("Barva")).toBe("color");
    expect(pickKindOf("Colour")).toBe("color");
    expect(pickKindOf("Materiál")).toBe("other");
    expect(pickKindOf(null)).toBe("other");
  });
  it("labels per language", () => {
    expect(pickLabels(cs.catalog, "size").long).toBe("Vybrat velikost");
    expect(pickLabels(cs.catalog, "other").long).toBe("Vybrat variantu");
    expect(pickLabels(en.catalog, "size").long).toBe("Choose a size");
    expect(pickLabels(en.catalog, "other").long).toBe("Choose a variant");
  });
  it("guesses size for clothing only", () => {
    expect(guessPickKind("wear")).toBe("size");
    expect(guessPickKind("home")).toBe("other");
    expect(guessPickKind(undefined)).toBe("other");
  });
});
