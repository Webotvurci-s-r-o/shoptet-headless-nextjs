import { describe, expect, it } from "vitest";
import { cardExtras, macroImage, materialLine, photoFit } from "@/lib/content/card-extras";
import type { Image } from "@/lib/domain/image";

const NBSP = String.fromCharCode(0xa0);
const main: Image = {
  src: "https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/shop/detail/4521_zebrovane-tilko---zepredu.jpg?6b1c317e",
  alt: "Žebrované tílko",
  width: 1200,
  height: 900,
};

describe("materialLine", () => {
  it("joins materials with a no-break space before the percent sign", () => {
    expect(materialLine([{ name: "Vlna", pct: 80 }, { name: "Polyamid", pct: 20 }])).toBe(`Vlna 80${NBSP}%, Polyamid 20${NBSP}%`);
  });
  it("shows the bare name without a percentage and nothing without materials", () => {
    expect(materialLine([{ name: "Len", pct: null }])).toBe("Len");
    expect(materialLine([])).toBeNull();
  });
});

describe("macroImage", () => {
  const shots = [
    { role: "front", caption: "Zepředu" },
    { role: "back", caption: "Zezadu" },
    { role: "macro", caption: "Žebrovaná pletenina" },
  ];
  it("derives the CDN name of the macro shot from the main image", () => {
    expect(macroImage(main, shots, "Žebrované tílko")?.src).toBe(
      "https://cdn.myshoptet.com/usr/656562.myshoptet.com/user/shop/detail/4521-2_zebrovane-tilko---zebrovana-pletenina.jpg?6b1c317e",
    );
  });
  it("is null without a macro shot or a main image", () => {
    expect(macroImage(main, shots.slice(0, 2), "x")).toBeNull();
    expect(macroImage(null, shots, "x")).toBeNull();
  });
});

describe("photoFit", () => {
  it("covers products inside the cropped middle and contains wide ones", () => {
    expect(photoFit([0.312, 0.1, 0.688, 0.9])).toBe("cover");
    expect(photoFit([0.1, 0.1, 0.9, 0.9])).toBe("contain");
    expect(photoFit(null)).toBe("cover");
  });
});

describe("cardExtras", () => {
  it("returns empty extras for products outside the demo catalog", () => {
    expect(cardExtras("Neznámý produkt", main, "cs")).toEqual({ materialLine: null, macro: null, fit: "cover" });
  });
  it("finds the material line of a catalog product by name", () => {
    expect(cardExtras("Žebrované tílko", main, "cs").materialLine).toBe(`Organická bavlna 100${NBSP}%`);
  });
});
