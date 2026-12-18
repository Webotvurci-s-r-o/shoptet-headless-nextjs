export interface CircumferenceNames {
  chest: string;
  waist: string;
}

/**
 * "Hrudník" → "Hrudník (cm)"; a column that already explains itself keeps one bracket: "Délka (od ramene k lemu, cm)".
 * Plain chest and waist columns hold circumferences, so they are named so ("Obvod hrudníku (cm)").
 */
export function columnLabel(c: string, unit: string, names?: CircumferenceNames): string {
  const plain = c.trim();
  const base = names
    ? /^(hrudn[ií]k|chest|bust)$/i.test(plain)
      ? names.chest
      : /^(pas|waist)$/i.test(plain)
        ? names.waist
        : c
    : c;
  return base.endsWith(")") ? `${base.slice(0, -1)}, ${unit})` : `${base} (${unit})`;
}

/** Compact header for narrow screens: no unit and no bracketed explanation ("Délka (od ramene k lemu)" → "Délka"). */
export function shortColumnLabel(c: string, names?: CircumferenceNames): string {
  const base = columnLabel(c, "", names).replace(/\s*\([^)]*\)\s*$/, "").trim();
  return base.length > 0 ? base : c;
}
