import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { hoodEn } from "@/i18n/hood";

/** Proper nouns that legitimately keep Czech letters in the English UI. */
const ALLOWED = ["Čeština", "vitrína", "Webotvůrci"];
const CZECH = /[ěščřžýáíéůúťďňĚŠČŘŽÝÁÍÉŮÚŤĎŇ]/;

function collect(value: unknown, path: string, out: string[]): void {
  if (typeof value === "string") out.push(`${path}=${value}`);
  else if (typeof value === "function") out.push(`${path}=${value.toString()}`);
  else if (Array.isArray(value)) value.forEach((v, i) => collect(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) collect(v, `${path}.${k}`, out);
}

describe("en dictionary", () => {
  it("has no Czech diacritics outside allowlisted proper nouns", () => {
    const entries: string[] = [];
    collect(en, "en", entries);
    collect(hoodEn, "hoodEn", entries);
    const bad = entries.filter((e) => CZECH.test(ALLOWED.reduce((s, w) => s.split(w).join(""), e.slice(e.indexOf("=") + 1))));
    expect(bad).toEqual([]);
  });
});

describe("delivery in EUR", () => {
  it("has a EUR price for every shipping and payment method", async () => {
    const { SHIPPING_PRICES, PAYMENT_PRICES, priceOf, shippingPrice, shippingTerm, methodName } = await import("@/config/delivery");
    for (const m of [...SHIPPING_PRICES, ...PAYMENT_PRICES]) {
      expect(priceOf(m, "EUR")).not.toBeNull();
      expect(methodName(m.guid, "en")).toBeTruthy();
    }
    expect(shippingPrice("c614c862-cec0-11f0-bb17-624eb2a81eaa", "EUR")).toBe("3.20");
    expect(shippingTerm("c614c862-cec0-11f0-bb17-624eb2a81eaa", "en")).toBe("1 to 3 working days");
    expect(shippingPrice("c614c862-cec0-11f0-bb17-624eb2a81eaa")).toBe("79");
  });
});
