import { stem } from "./stem";

/** Splits `text` into segments, marking words that start with a query term (diacritics-insensitive). */
export interface Segment {
  text: string;
  match: boolean;
}

function fold(char: string): string {
  return char.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();
}

export function highlight(text: string, query: string): Segment[] {
  const terms = fold(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 0);
  if (terms.length === 0) return [{ text, match: false }];

  // Folded text with a map back to the original index (folding can change length).
  let folded = "";
  const origin: number[] = [];
  let i = 0;
  for (const ch of text) {
    const f = fold(ch);
    for (let k = 0; k < f.length; k++) origin.push(i);
    folded += f;
    i += ch.length;
  }

  const marked = new Array<boolean>(text.length).fill(false);
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const at = folded.indexOf(term, from);
      if (at < 0) break;
      const wordStart = at === 0 || !/[\p{L}\p{N}]/u.test(folded[at - 1] ?? "");
      if (wordStart) {
        const end = (origin[at + term.length - 1] ?? 0) + 1;
        for (let p = origin[at] ?? 0; p < Math.min(end, text.length); p++) marked[p] = true;
      }
      from = at + term.length;
    }
  }

  // Inflected forms: "len" also marks "lněná" (same stem).
  const stems = terms.map(stem);
  for (const m of folded.matchAll(/[\p{L}\p{N}]+/gu)) {
    const at = m.index ?? 0;
    const ws = stem(m[0]);
    if (!stems.some((t) => t.length >= 2 && ws.startsWith(t))) continue;
    const end = (origin[at + m[0].length - 1] ?? 0) + 1;
    const first = origin[at] ?? 0;
    if (marked.slice(first, end).some(Boolean)) continue; // already marked by a plain prefix match
    for (let p = first; p < Math.min(end, text.length); p++) marked[p] = true;
  }

  const out: Segment[] = [];
  let start = 0;
  for (let p = 1; p <= text.length; p++) {
    if (p === text.length || marked[p] !== marked[start]) {
      out.push({ text: text.slice(start, p), match: marked[start] === true });
      start = p;
    }
  }
  return out;
}
