const LETTER = ["xxs", "xs", "s", "m", "l", "xl", "xxl", "xxxl", "xxxxl"];
const ALIAS: Record<string, string> = { "3xl": "xxxl", "4xl": "xxxxl" };

/** Rank of a clothing size label, or null when it is not a known size. */
function rank(label: string): number | null {
  const l = label.trim().toLowerCase().replace(/\s+/g, "");
  const i = LETTER.indexOf(ALIAS[l] ?? l);
  return i === -1 ? null : i;
}

/** Sort comparator: XS < S < M < L < XL < XXL, numbers ascending, anything else last (by label, Czech collation). */
export function compareSizes(a: string, b: string): number {
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== null && rb !== null) return ra - rb;
  if (ra !== null) return -1;
  if (rb !== null) return 1;
  const na = Number.parseFloat(a.replace(",", "."));
  const nb = Number.parseFloat(b.replace(",", "."));
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  if (!Number.isNaN(na) && Number.isNaN(nb)) return -1;
  if (Number.isNaN(na) && !Number.isNaN(nb)) return 1;
  return a.localeCompare(b, "cs");
}

/** True when every label is a known letter size or a number (so the whole set is safe to size-sort). */
export function isSizeSet(labels: string[]): boolean {
  return labels.length > 0 && labels.every((l) => rank(l) !== null || !Number.isNaN(Number.parseFloat(l.replace(",", "."))));
}

/** Filter group (parameter label) that holds sizes: "Velikost", "Size". */
export function isSizeGroupLabel(label: string): boolean {
  return /^(velikost|size)\b/i.test(label.trim());
}
