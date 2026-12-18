import { describe, expect, it } from "vitest";
import { knownStock, piecesOverStock } from "@/lib/domain/stock";
import { cs } from "@/i18n/cs";
import { en } from "@/i18n/en";

describe("knownStock", () => {
  it("reads whole numbers", () => {
    expect(knownStock("4")).toBe(4);
    expect(knownStock("4.00")).toBe(4);
  });
  it("treats unknown, plenty and negative as null", () => {
    expect(knownStock("> 5")).toBeNull();
    expect(knownStock("0")).toBeNull();
    expect(knownStock("-66.5")).toBeNull();
    expect(knownStock(null)).toBeNull();
  });
});

describe("piecesOverStock", () => {
  it("counts only pieces above a known stock", () => {
    expect(piecesOverStock(4, 4)).toBe(0);
    expect(piecesOverStock(4, 6)).toBe(2);
    expect(piecesOverStock(null, 99)).toBe(0);
  });
});

describe("added confirmation plural", () => {
  const t = cs.cart.ui.addedPieces;
  it("uses the real count", () => {
    expect(t(1, 1)).toBe("Přidáno 1 kus");
    expect(t(3, 3)).toBe("Přidáno 3 kusy");
    expect(t(5, 5)).toBe("Přidáno 5 kusů");
  });
});

describe("split delivery text (AR3)", () => {
  it("cs: only pieces in stock get the date, plural of the rest", () => {
    expect(cs.pdp.splitDelivery(4, 1, "weekday", "v pondělí", "v úterý")).toBe(
      "4 ks odešleme v pondělí, doručíme v úterý. Zbylý 1 ks doposíláme, termín zatím neznáme.",
    );
    expect(cs.pdp.splitDelivery(4, 2, "today", "v pátek", "v pondělí")).toContain("4 ks odešleme dnes, doručíme v pondělí. Zbylé 2 ks doposíláme");
    expect(cs.cart.ui.splitDelivery(2, 5, "tomorrow", "v úterý", "ve středu")).toContain("odešleme zítra");
    expect(cs.cart.ui.splitDelivery(2, 5, "tomorrow", "v úterý", "ve středu")).toContain("Zbylých 5 ks doposíláme");
  });
  it("en: singular and plural", () => {
    expect(en.pdp.splitDelivery(4, 1, "weekday", "on Monday", "on Tuesday")).toBe(
      "4 pcs ship on Monday, arrive on Tuesday. The remaining 1 pc ships later, date not known yet.",
    );
    expect(en.cart.ui.splitDelivery(1, 5, "today", "", "on Friday")).toContain("1 pc ships today, arrives on Friday");
    expect(en.cart.ui.splitDelivery(1, 5, "today", "", "on Friday")).toContain("remaining 5 pcs");
  });
});

describe("stockSplit (cart + wanted share the stock)", () => {
  it("splits 4 wanted with 1 already in cart and stock 4 as 3 + 1", async () => {
    const { stockSplit } = await import("@/lib/domain/stock");
    expect(stockSplit(4, 1, 4)).toEqual({ ship: 3, rest: 1 });
    expect(stockSplit(4, 0, 4)).toEqual({ ship: 4, rest: 0 });
    expect(stockSplit(4, 4, 2)).toEqual({ ship: 0, rest: 2 });
    expect(stockSplit(4, 6, 2)).toEqual({ ship: 0, rest: 2 });
    expect(stockSplit(null, 9, 5)).toEqual({ ship: 5, rest: 0 });
  });
});

describe("cartHasSplit", () => {
  it("is true when any line goes over its known stock", async () => {
    const { cartHasSplit } = await import("@/lib/domain/stock");
    expect(cartHasSplit([{ stock: 4, quantity: 5 }, { stock: null, quantity: 9 }])).toBe(true);
    expect(cartHasSplit([{ stock: 4, quantity: 4 }, { stock: null, quantity: 9 }])).toBe(false);
  });
});
