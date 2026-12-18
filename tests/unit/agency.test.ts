import { describe, expect, it } from "vitest";
import { agencyOfferUrlFor, agencyUrl, agencyUrlFor } from "@/config/agency";

describe("agencyUrl", () => {
  it("defaults to the agency site with the demo utm tag", () => {
    expect(agencyUrl(undefined)).toBe("https://www.webotvurci.cz/?utm_source=vitrina-demo");
  });
  it("uses the configured URL and keeps an existing utm_source", () => {
    expect(agencyUrl("https://example.com/kontakt")).toBe("https://example.com/kontakt?utm_source=vitrina-demo");
    expect(agencyUrl("https://example.com/?utm_source=x")).toBe("https://example.com/?utm_source=x");
  });
  it("falls back on an invalid value", () => {
    expect(agencyUrl("nonsense")).toBe("https://www.webotvurci.cz/?utm_source=vitrina-demo");
  });
});

describe("agencyUrlFor", () => {
  it("adds the placement as utm_medium", () => {
    expect(agencyUrlFor("hood", undefined)).toBe("https://www.webotvurci.cz/?utm_source=vitrina-demo&utm_medium=hood");
  });
});

describe("English locale", () => {
  it("leads to the English agency site", () => {
    expect(agencyUrl(undefined, "en")).toBe("https://www.webmakeria.com/?utm_source=vitrina-demo");
    expect(agencyUrlFor("signature", undefined, "en")).toBe("https://www.webmakeria.com/?utm_source=vitrina-demo&utm_medium=signature");
  });
  it("leads to the English service page", () => {
    expect(agencyOfferUrlFor("hood", undefined, "en")).toBe(
      "https://www.webmakeria.com/services/shoptet/shoptet-premium/?utm_source=vitrina-demo&utm_medium=hood",
    );
  });
  it("keeps an explicit override in both languages", () => {
    expect(agencyOfferUrlFor("contact", "https://example.com/x", "en")).toBe("https://example.com/x?utm_source=vitrina-demo&utm_medium=contact");
  });
});

describe("agencyOfferUrlFor", () => {
  it("leads to the Shoptet Premium service page with utm tags", () => {
    expect(agencyOfferUrlFor("hood", undefined)).toBe(
      "https://www.webotvurci.cz/sluzby/shoptet/shoptet-premium-e-shop-bez-limitu/?utm_source=vitrina-demo&utm_medium=hood",
    );
  });
  it("can be overridden", () => {
    expect(agencyOfferUrlFor("contact", "https://example.com/poptavka")).toBe(
      "https://example.com/poptavka?utm_source=vitrina-demo&utm_medium=contact",
    );
  });
});
