import { describe, expect, it } from "vitest";
import {
  apiLocale,
  currencyOf,
  getDictFor,
  hreflangAlternates,
  isLocale,
  localeKey,
  localePath,
  localeTag,
  splitLocalePath,
  switchLocalePath,
  toLocale,
} from "@/i18n";
import { cs } from "@/i18n/cs";
import { formatMoney } from "@/lib/domain/money";

describe("locale helpers", () => {
  it("recognises locales and falls back to cs", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(toLocale("xx")).toBe("cs");
    expect(currencyOf("en")).toBe("EUR");
    expect(currencyOf("cs")).toBe("CZK");
  });

  it("sends no API headers for cs so cache keys and costs stay unchanged", () => {
    expect(apiLocale("cs")).toEqual({});
    expect(apiLocale("en")).toEqual({ lang: "en", currency: "EUR" });
  });

  it("composes cache keys and tags with language and currency", () => {
    expect(localeKey("cs")).toBe("cs-CZK");
    expect(localeKey("en")).toBe("en-EUR");
    expect(localeTag("en")).toBe("locale:en-EUR");
  });

  it("prefixes only internal paths for en", () => {
    expect(localePath("cs", "/kosik/")).toBe("/kosik/");
    expect(localePath("en", "/kosik/")).toBe("/en/kosik/");
    expect(localePath("en", "/")).toBe("/en/");
    expect(localePath("en", "/en/kosik/")).toBe("/en/kosik/");
    expect(localePath("en", "https://example.com/x/")).toBe("https://example.com/x/");
    expect(localePath("en", "//cdn.example.com/x")).toBe("//cdn.example.com/x");
  });

  it("splits and switches locale paths keeping the page", () => {
    expect(splitLocalePath("/en/panske-obleceni/")).toEqual({ locale: "en", path: "/panske-obleceni/" });
    expect(splitLocalePath("/panske-obleceni/")).toEqual({ locale: "cs", path: "/panske-obleceni/" });
    expect(splitLocalePath("/enduro/")).toEqual({ locale: "cs", path: "/enduro/" });
    expect(splitLocalePath("/cs/svicny-a-vune/vonne-tycinky/")).toEqual({ locale: "cs", path: "/svicny-a-vune/vonne-tycinky/" });
    expect(switchLocalePath("/cs/svicny-a-vune/", "en")).toBe("/en/svicny-a-vune/");
    expect(splitLocalePath("/csv-export/")).toEqual({ locale: "cs", path: "/csv-export/" });
    expect(switchLocalePath("/panske-obleceni/", "en")).toBe("/en/panske-obleceni/");
    expect(switchLocalePath("/en/panske-obleceni/", "cs")).toBe("/panske-obleceni/");
  });

  it("builds hreflang alternates with x-default", () => {
    expect(hreflangAlternates("/kosik/")).toEqual({ cs: "/kosik/", en: "/en/kosik/", "x-default": "/kosik/" });
  });
});

describe("money per locale", () => {
  it("formats CZK for cs and EUR for en", () => {
    const czk = formatMoney({ amount: "260", currency: "CZK" }, "cs").replace(/\s/g, " ");
    const eur = formatMoney({ amount: "10.40", currency: "EUR" }, "en");
    expect(czk).toBe("260 Kč");
    expect(eur).toBe("€10.40");
  });
});

describe("dictionaries", () => {
  it("returns the dictionary of a locale", () => {
    expect(getDictFor("cs")).toBe(cs);
    expect(getDictFor("en").layout.skip).toBe("Skip to content");
    expect(getDictFor("en").cart.ui.checkout).toBe("Checkout");
    expect(getDictFor("en").catalog.productsCount(1)).toBe("1 product");
  });
});

describe("information page slugs between locales", () => {
  it("maps cs <-> en page slugs and leaves other paths alone", async () => {
    const { pagePathFor, switchLocalePath } = await import("@/i18n/locale");
    expect(pagePathFor("/o-nas/", "en")).toBe("/about-us/");
    expect(pagePathFor("/about-us/", "cs")).toBe("/o-nas/");
    expect(pagePathFor("/contact-us/", "cs")).toBe("/kontakty/");
    expect(pagePathFor("/odevy/", "en")).toBe("/odevy/");
    expect(pagePathFor("/odevy/tricko/", "en")).toBe("/odevy/tricko/");
    expect(switchLocalePath("/en/about-us/", "cs")).toBe("/o-nas/");
    expect(switchLocalePath("/o-nas/", "en")).toBe("/en/about-us/");
  });
});

describe("switchLocaleSearch", () => {
  it("converts the price filter by the shop rate, rounding outward", async () => {
    const { switchLocaleSearch } = await import("@/i18n/locale");
    expect(switchLocaleSearch("?max=40", "en", "cs")).toBe("?max=1000");
    expect(switchLocaleSearch("?min=10&max=40&sort=price", "en", "cs")).toBe("?min=250&max=1000&sort=price");
    expect(switchLocaleSearch("?min=1000&max=1010", "cs", "en")).toBe("?min=40&max=41");
    expect(switchLocaleSearch("?min=1010", "cs", "en")).toBe("?min=40");
    expect(switchLocaleSearch("?q=coat&min=abc", "en", "cs")).toBe("?q=coat&min=abc");
    expect(switchLocaleSearch("", "en", "cs")).toBe("");
    expect(switchLocaleSearch("?min=19.60&max=19.60", "en", "cs")).toBe("?min=490&max=490");
    expect(switchLocaleSearch("?max=19.65", "en", "cs")).toBe("?max=492");
    expect(switchLocaleSearch("?max=40", "cs", "cs")).toBe("?max=40");
  });
});

describe("switchLocalePath", () => {
  it("maps blog pages to their counterpart and back", async () => {
    const { switchLocalePath } = await import("@/i18n/locale");
    expect(switchLocalePath("/denik-vylohy/pece-o-len/", "en")).toBe("/en/journal/caring-for-linen/");
    expect(switchLocalePath("/cs/denik-vylohy/", "en")).toBe("/en/journal/");
    expect(switchLocalePath("/denik-vylohy/strana-2/", "en")).toBe("/en/journal/page-2/");
    expect(switchLocalePath("/en/journal/page-2/", "cs")).toBe("/denik-vylohy/strana-2/");
    expect(switchLocalePath("/en/journal/caring-for-linen/", "cs")).toBe("/denik-vylohy/pece-o-len/");
    expect(switchLocalePath("/en/journal/", "cs")).toBe("/denik-vylohy/");
  });
  it("keeps the counterpart for translated pages and the way back", async () => {
    const { switchLocalePath } = await import("@/i18n/locale");
    expect(switchLocalePath("/o-nas/", "en")).toBe("/en/about-us/");
    expect(switchLocalePath("/panske-obleceni/", "en")).toBe("/en/panske-obleceni/");
    expect(switchLocalePath("/en/panske-obleceni/", "cs")).toBe("/panske-obleceni/");
  });
});
