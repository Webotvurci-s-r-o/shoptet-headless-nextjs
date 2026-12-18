/**
 * Light Czech stemming for product search. Works on diacritics-folded lowercase words.
 * Two steps: material roots with irregular forms (len ↔ lněný, lnu) map to one canonical root,
 * everything else loses a common inflection suffix (adjective, noun and case endings).
 */

/** Pattern of folded forms → canonical root. Order matters (first match wins). */
const MATERIAL_ROOTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(len|lnu|lne|lnem|lnen\w*|lnen)$/, "len"],
  [/^(bavln\w*)$/, "bavln"],
  [/^(vln\w*)$/, "vln"],
  [/^(keramik\w*|keramic\w*)$/, "keramik"],
  [/^(kuz\w*|kozen\w*|kuze)$/, "kuz"],
  [/^(drev\w*)$/, "drev"],
  [/^(sklen\w*|sklo|skla|sklu)$/, "skl"],
  [/^(hedvab\w*)$/, "hedvab"],
  [/^(kov|kovu|kovem|kovov\w*)$/, "kov"],
  [/^(konop\w*)$/, "konop"],
  [/^(platn\w*)$/, "platn"],
];

/** Canonical material roots (used to pick material words out of free text). */
export const MATERIAL_STEMS: ReadonlySet<string> = new Set(MATERIAL_ROOTS.map(([, root]) => root));

// Longest first so "ovych" wins over "ych".
const SUFFIXES = [
  "ovych", "ovymi", "ovemu", "ovich",
  "ymi", "ych", "eho", "emu", "ich", "ovy", "ova", "ove", "ovi", "ovou",
  "ou", "um", "ym", "im", "em", "ek", "ky", "ka", "ku", "ce", "ci",
  "y", "i", "e", "a", "u", "o",
];

export function stem(folded: string): string {
  if (folded.length < 3) return folded;
  for (const [re, root] of MATERIAL_ROOTS) if (re.test(folded)) return root;
  for (const s of SUFFIXES) {
    if (folded.endsWith(s) && folded.length - s.length >= 3) return folded.slice(0, -s.length);
  }
  return folded;
}
