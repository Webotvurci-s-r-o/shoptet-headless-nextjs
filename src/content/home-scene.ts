/**
 * The hero scene of the homepage (design v5 §6): one photo, the things in it, where their hotspots sit.
 * Hand-written (editorial.ts is generated). Positions are percent of the 16:10 photo, placed on the real picture
 * (`public/editorial/v5/corner-reading-wide`). The photo shows one colour of each product, hence `variantCode`.
 */
export interface SceneItem {
  /** Shoptet indexName of the product. */
  indexName: string;
  /** Variant shown in the photo (the one "Nakoupit scénu" and the hotspot card add). */
  variantCode: string;
  /** Hotspot position on the wide photo, percent. */
  x: number;
  y: number;
}

export interface HomeScene {
  /** Id in tones.ts (panel colour). */
  id: string;
  src: string;
  width: number;
  height: number;
  alt: { cs: string; en: string };
  title: { cs: string; en: string };
  lead: { cs: string; en: string };
  /** Mobile: the 4:5 box shows this part of the photo (CSS object-position x, percent). */
  mobileFocusX: number;
  items: readonly SceneItem[];
}

export const HOME_SCENE: HomeScene = {
  id: "corner-reading-wide",
  src: "/editorial/v5/corner-reading-wide.webp",
  width: 2560,
  height: 1600,
  alt: {
    cs: "Roh pohovky u okna: lněný polštář, vlněná deka, sójová svíčka na stolku a kameninová váza se sušenou trávou",
    en: "A sofa corner by the window: linen cushion, wool throw, soy candle on a side table and a stoneware vase with dry grass",
  },
  title: { cs: "Čtecí kout na dlouhé večery", en: "A reading corner for long evenings" },
  lead: {
    cs: "Len, vlna a kamenina. Čtyři věci, které spolu dělají jeden klidný roh obýváku.",
    en: "Linen, wool and stoneware. Four things that together make one calm corner of the living room.",
  },
  mobileFocusX: 40,
  items: [
    { indexName: "lneny-povlak-na-polstar", variantCode: "TEX-01-TERRACOTTA", x: 27, y: 45 },
    { indexName: "vlnena-deka", variantCode: "TEX-02-OCHRE", x: 47, y: 64 },
    { indexName: "sojova-svicka-ve-skle", variantCode: "SVI-01", x: 76, y: 63 },
    { indexName: "vaza-z-kameniny", variantCode: "KER-01", x: 84, y: 46 },
  ],
};

/** Share of the photo width the mobile 4:5 box shows: (4/5) / (16/10). */
const MOBILE_VISIBLE = 50;

/** Hotspot x in the mobile crop (percent of the box), or null when the thing is outside it. */
export function mobileX(scene: Pick<HomeScene, "mobileFocusX">, x: number): number | null {
  const start = (100 - MOBILE_VISIBLE) * (scene.mobileFocusX / 100);
  const rel = ((x - start) / MOBILE_VISIBLE) * 100;
  return rel >= 6 && rel <= 94 ? Math.round(rel * 10) / 10 : null;
}
