import { isTone, type Tone } from "@/lib/domain/tone";

/**
 * Hand-picked colour tone per product code (Shoptet has no such field): only products on the home page and in scenes,
 * the colour is the dominant colour of the thing. Everything else is neutral (no entry).
 */
export const PRODUCT_TONES: Readonly<Record<string, Tone>> = {
  // Reading corner
  "TEX-02": "ochre", "TEX-01": "brick", "KER-01": "moss", "SVI-01": "wine",
  // Table corner
  "NAD-02": "cobalt", "NAD-01": "cobalt", "KUC-01": "brick", "NAD-06": "moss",
  // Desk corner
  "PSA-05": "moss", "PSA-04": "brick", "PSA-06": "moss", "ZAP-02": "cobalt", "PSA-07": "ochre",
  // Scene "Odchod z domu"
  "BUN-01": "wine", "SAT-03": "moss", "TAS-01": "wine", "SAT-01": "ochre",
  // Scene "Šatník"
  "TRK-02": "ochre", "TRK-04": "cobalt", "KAL-01": "moss", "KAL-02": "brick",
};

/** The panel next to a scene takes the tone of the thing that carries it (blanket, mug, lamp, coat, trousers). */
export const SCENE_TONES: Readonly<Record<string, Tone>> = {
  "corner-reading-wide": "ochre",
  "corner-table-wide": "cobalt",
  "corner-desk-wide": "moss",
  "scene-odchod": "wine",
  "scene-satnik": "brick",
};

/** Products in the two new scenes (not in editorial.ts yet, see docs/reports/editorial-photos-v5.md). */
export const SCENE_PRODUCTS: Readonly<Record<string, readonly string[]>> = {
  "scene-odchod": ["BUN-01", "SAT-03", "TAS-01", "SAT-01"],
  "scene-satnik": ["TRK-02", "TRK-04", "KAL-01", "KAL-02"],
};

/** Tone of a product by its own code or a variant code ("TEX-01-TER" -> "TEX-01"); undefined = neutral. */
export function toneOfCode(code: string | null | undefined): Tone | undefined {
  if (!code) return undefined;
  const upper = code.toUpperCase();
  const hit = PRODUCT_TONES[upper] ?? PRODUCT_TONES[upper.split("-").slice(0, 2).join("-")];
  return isTone(hit) ? hit : undefined;
}

export function toneOfScene(id: string): Tone | undefined {
  return SCENE_TONES[id];
}
