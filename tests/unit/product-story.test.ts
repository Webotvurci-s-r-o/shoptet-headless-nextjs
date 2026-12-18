import { describe, expect, it } from "vitest";
import {
  createStoryIndex,
  imageStem,
  mapStory,
  pairingCodes,
  resolveShots,
  variantShotIndex,
  type RawCatalogProduct,
} from "@/lib/content/product-story";
import { multiplyMoney } from "@/lib/domain/money";

const bag: RawCatalogProduct = {
  code: "TAS-03",
  world: "acc",
  defaultCategory: "tasky-a-batohy",
  pick: { cs: "Batoh, který unese celý den.", en: "A backpack for the whole day." },
  highlight: { title: { cs: "Magnetická přezka", en: "Magnetic buckle" }, text: { cs: "Zapne se jednou rukou.", en: "One hand." }, focus: [0.4, 0.6], zoom: 2 },
  materials: [{ name: { cs: "Recyklovaný polyester", en: "Recycled polyester" }, pct: 100 }],
  care: ["hand", "nobleach", "unknown-symbol"],
  dimensions: { w: 30, h: 44, d: 14, volume: 18000, fits: { cs: "notebook 15″", en: "15″ laptop" } },
  images: [
    { role: "front", file: "TAS-03-1.jpg", caption: { cs: "Zepředu", en: "Front" } },
    { role: "macro", file: "TAS-03-2.jpg", caption: "Přezka" },
  ],
  variants: [{ code: "TAS-03-BLACK" }],
};

const img = (src: string) => ({ src, alt: "TAS 03 1", width: null, height: null });

describe("product story adapter", () => {
  it("maps localized fields and drops unknown care symbols", () => {
    const s = mapStory(bag, "cs");
    expect(s.pick).toBe("Batoh, který unese celý den.");
    expect(s.highlight?.title).toBe("Magnetická přezka");
    expect(s.care).toEqual(["hand", "nobleach"]);
    expect(s.dimensions?.fits).toEqual(["notebook 15″"]);
    expect(mapStory(bag, "en").pick).toBe("A backpack for the whole day.");
  });

  it("survives a bare product: every section empty, no placeholder text", () => {
    const s = mapStory({ code: "X-1" }, "cs");
    expect(s).toMatchObject({ pick: null, highlight: null, materials: [], care: [], dimensions: null, sizeChart: null, pairings: [], shots: [] });
  });

  it("finds a product by its own or a variant code", () => {
    const index = createStoryIndex({ products: [bag] });
    expect(index.find(["tas-03-black"])?.code).toBe("TAS-03");
    expect(index.find([null, "nope"])).toBeNull();
  });

  it("pairs CDN images with story shots by file name", () => {
    const story = mapStory(bag, "cs");
    const shots = resolveShots(
      [img("https://cdn.myshoptet.com/usr/x/user/shop/orig/4590_tas-03-1.jpg"), img("https://cdn.myshoptet.com/usr/x/user/shop/orig/4590-1_tas-03-2.jpg")],
      story,
      "Městský batoh",
    );
    expect(shots.map((s) => s.role)).toEqual(["front", "macro"]);
    expect(shots[0]?.caption).toBe("Zepředu");
    expect(shots[0]?.image.alt).toBe("Městský batoh");
    expect(imageStem("4590-1_tas-03-2.jpg")).toBe("4590-1");
    expect(variantShotIndex(img("https://cdn.myshoptet.com/usr/x/user/shop/orig/4590-1.jpg"), shots)).toBe(1);
  });

  it("pairs re-uploaded images by caption in the description or file name", () => {
    const story = mapStory(bag, "cs");
    const shots = resolveShots(
      [
        { src: "https://cdn/x/orig/4590_mestsky-batoh---zepredu.jpg?1", alt: "Městský batoh – Zepředu", width: null, height: null },
        { src: "https://cdn/x/orig/4590-1_mestsky-batoh---prezka.jpg?1", alt: "", width: null, height: null },
        { src: "https://cdn/x/orig/4590-2_neco.jpg", alt: "Něco", width: null, height: null },
      ],
      story,
      "Městský batoh",
    );
    expect(shots.map((s) => s.role)).toEqual(["front", "macro", null]);
  });

  it("keeps height and size of an on-model shot, paired by caption", () => {
    const coat: RawCatalogProduct = {
      code: "BUN-01",
      images: [
        { role: "front", file: "BUN-01-1.jpg", caption: { cs: "Zepředu", en: "Front" } },
        { role: "onmodel", file: "BUN-01-6.jpg", caption: { cs: "Na postavě", en: "On model" }, model: { heightCm: 172, size: "M" } },
      ],
    };
    const shots = resolveShots(
      [
        { src: "https://cdn/x/orig/4566_vlneny-kabat---zepredu.jpg", alt: "Vlněný kabát – Zepředu", width: null, height: null },
        { src: "https://cdn/x/orig/4566-5_vlneny-kabat---na-postave.jpg", alt: "Vlněný kabát – Na postavě", width: null, height: null },
      ],
      mapStory(coat, "en"),
      "Wool coat",
    );
    expect(shots.map((s) => s.role)).toEqual(["front", "onmodel"]);
    expect(shots[0]?.model).toBeUndefined();
    expect(shots[1]?.model).toEqual({ heightCm: 172, size: "M" });
  });

  it("stays in the department: same world fills up, other worlds are never used", () => {
    const others: RawCatalogProduct[] = [
      { code: "TAS-01", world: "acc", defaultCategory: "penezenky" },
      { code: "TAS-02", world: "acc", defaultCategory: "kabelky" },
      { code: "BOT-01", world: "wear", defaultCategory: "tenisky" },
    ];
    const index = createStoryIndex({ products: [bag, ...others] });
    const codes = pairingCodes(mapStory(bag, "cs"), index, 3).map((p) => p.code);
    expect(codes.sort()).toEqual(["TAS-01", "TAS-02"]);
  });
});

describe("multiplyMoney", () => {
  it("multiplies decimal strings exactly and rejects fractions", () => {
    expect(multiplyMoney({ amount: "2190.00", currency: "CZK" }, 3).amount).toBe("6570.00");
    expect(() => multiplyMoney({ amount: "1", currency: "CZK" }, 1.5)).toThrow();
  });
});
