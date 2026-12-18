/** Czech typography helpers. Applied at render time, stored data stays as is. */
const NBSP = " ";

/** A one-letter preposition or conjunction (k, s, v, z, o, u, a, i) must not end a line. */
const ORPHAN = /(?<![\p{L}\p{N}_])([kvszouai]) (?=\S)/giu;
/** Thousands groups: "5 490" -> "5<nbsp>490" (also when already separated by a normal space). */
const THOUSANDS = /(?<=\d) (?=\d{3}(?!\d))/g;
/** A number glued to its unit: "5490 Kč", "80 %", "12 cm". */
const UNIT = /(\d) (?=(?:Kč|CZK|EUR|€|%|‰|°C|kg|g|mg|ml|cl|l|mm|cm|m|m2|m²|W|kW|V|Ah|mAh|ks|let|roků?|dnů|dny|dní|hod|min)(?![\p{L}\p{N}]))/gu;

/** Replaces spaces after one-letter words, inside thousands groups and before units with a no-break space (plain text). */
export function nbsp(text: string): string {
  return text
    .replace(ORPHAN, `$1${NBSP}`)
    .replace(THOUSANDS, NBSP)
    .replace(UNIT, `$1${NBSP}`);
}

/** Same for an HTML fragment: only text between tags is touched, never attributes. */
export function nbspHtml(html: string): string {
  return html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith("<") ? part : nbsp(part)))
    .join("");
}
