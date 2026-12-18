import { describe, expect, it } from "vitest";
import { applyShopContact, dropContactDuplicates, splitSections } from "@/lib/content/blocks";
import { buildShippingCards } from "@/lib/content/shipping";


describe("content blocks", () => {
  it("swaps legacy contact values", () => {
    expect(applyShopContact("a hello@vitrina.example b")).toContain("hello@vitrina.webotvurci.cz");
  });
  it("unifies the dispatch promise", () => {
    const out = applyShopContact("<p>Zboží expedujeme zpravidla do 2 pracovních dnů od přijetí objednávky (od připsání platby, pokud je platba předem).</p>");
    expect(out).toContain("Objednávky do 14:00 v pracovní den odesíláme ještě ten den");
    expect(out).not.toContain("zpravidla");
  });
  it("splits sections and adds anchors", () => {
    const s = splitSections("<p>lead</p><h2>Co je nové</h2><p>a</p>");
    expect(s.map((x) => x.id)).toEqual([null, "co-je-nove"]);
    expect(s[1]!.html).toContain('<h2 id="co-je-nove">');
  });
  it("builds shipping cards from config prices", () => {
    const czk = (amount: string) => ({ amount, currency: "CZK" });
    const c = buildShippingCards(
      { payments: [{ code: "paymentCard", name: "Platba kartou", price: czk("0") }], shipping: [{ name: "Kurýr na adresu", description: "doručení do 2 dnů", price: czk("99") }] },
      "Zdarma",
    );
    expect(c.shipping[0]).toMatchObject({ name: "Kurýr na adresu", note: "Doručení do 2 dnů" });
    expect(c.shipping[0]!.price).toMatch(/99/);
    expect(c.payments[0]!.price).toBe("Zdarma");
    expect(buildShippingCards(null, "Zdarma")).toEqual({ shipping: [], payments: [] });
  });
  it("drops contact list items that repeat the card", () => {
    const out = dropContactDuplicates("<ul> <li><strong>E-mail:</strong> a@b.cz</li> <li><strong>Telefon:</strong> 1</li> <li><strong>Reklamace:</strong> x</li></ul>");
    expect(out).toBe("<ul> <li><strong>Reklamace:</strong> x</li></ul>");
  });
});
