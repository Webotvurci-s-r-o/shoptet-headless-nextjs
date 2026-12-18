/**
 * Light English stemming for product search (folded lowercase words): plural endings only,
 * plus canonical material words so "woollen", "wooden" and "wool" meet in one root.
 * The Czech stemmer is never applied to English queries.
 */

/** Pattern → canonical English material root (the root is itself a word of the language). */
const MATERIAL_ROOTS_EN: ReadonlyArray<readonly [RegExp, string]> = [
  [/^linens?$/, "linen"],
  [/^(wool\w*|woolen|woollen)$/, "wool"],
  [/^cotton\w*$/, "cotton"],
  [/^leather\w*$/, "leather"],
  [/^(wood|woods|wooden)$/, "wood"],
  [/^glass\w*$/, "glass"],
  [/^ceramic\w*$/, "ceramic"],
  [/^silk\w*$/, "silk"],
  [/^(metal|metals|metallic)$/, "metal"],
  [/^hemp\w*$/, "hemp"],
  [/^canvas\w*$/, "canvas"],
];

export const MATERIAL_STEMS_EN: ReadonlySet<string> = new Set(MATERIAL_ROOTS_EN.map(([, root]) => root));

/** Canonical Czech material root (see stem.ts) → English material word, to index materials in both languages. */
export const MATERIAL_CS_TO_EN: Readonly<Record<string, string>> = {
  len: "linen",
  bavln: "cotton",
  vln: "wool",
  keramik: "ceramic",
  kuz: "leather",
  drev: "wood",
  skl: "glass",
  hedvab: "silk",
  kov: "metal",
  konop: "hemp",
  platn: "canvas",
};

export function stemEn(folded: string): string {
  if (folded.length < 3) return folded;
  for (const [re, root] of MATERIAL_ROOTS_EN) if (re.test(folded)) return root;
  if (folded.length > 4 && folded.endsWith("ies")) return `${folded.slice(0, -3)}y`;
  if (folded.length > 4 && /(ss|x|ch|sh|z)es$/.test(folded)) return folded.slice(0, -2);
  if (folded.length > 3 && folded.endsWith("s") && !/(ss|us|is)$/.test(folded)) return folded.slice(0, -1);
  return folded;
}
