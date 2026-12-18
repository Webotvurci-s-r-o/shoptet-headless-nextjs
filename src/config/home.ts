import { HOME_SCENE } from "@/content/home-scene";

/**
 * Homepage features (H3). Products are picked by Shoptet indexName; each has a macro photo of its material in the
 * demo catalog (cardExtras derives it), which is what the hero, the department index and "Materiál zblízka" show.
 */

/** Department slug -> its two products: the first one's macro appears on hover, both packshots stand in the row. */
export const DEPT_FEATURES: Readonly<Record<string, readonly [string, string]>> = {
  odevy: ["lnene-kalhoty", "svetr-z-merino-vlny"],
  doplnky: ["kozena-kabelka", "kasmirovy-sal"],
  domov: ["lneny-povlak-na-polstar", "vaza-z-kameniny"],
  "stul-a-kuchyne": ["hrnek-z-kameniny", "prkenko-z-orechu"],
  "psaci-stul": ["kozena-podlozka-na-stul", "stolni-lampa"],
};

/** The product of the hero: macro photo across the page, packshot on the tag. */
export const HERO_FEATURE = "vlnena-deka";

/** "Materiál zblízka" rotates daily through these (only those with a macro, a pick sentence and a care note qualify). */
export const FOCUS_CANDIDATES: readonly string[] = ["vlneny-kabat", "lnene-kalhoty", "lneny-povlak-na-polstar", "kasmirovy-sal", "kozena-kabelka", "vlnena-deka"];

/** The two packshots beside the table scene "Prostřeno na neděli" (NAD-02 mug, NAD-06 carafe). */
export const TABLE_FEATURES: readonly [string, string] = ["hrnek-z-kameniny", "karafa-na-vodu"];

export function featureNames(): string[] {
  const scene = HOME_SCENE.items.map((i) => i.indexName);
  return [...new Set([HERO_FEATURE, ...Object.values(DEPT_FEATURES).flat(), ...FOCUS_CANDIDATES, ...TABLE_FEATURES, ...scene])];
}
