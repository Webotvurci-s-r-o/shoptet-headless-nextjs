import { LEGACY_CONTACT, LEGACY_DISPATCH } from "@/config/shop";

/** Swaps demo contact values and the dispatch promise of older admin texts for the current ones (single source: src/config/shop.ts). */
export function applyShopContact(html: string): string {
  return [...LEGACY_CONTACT, ...LEGACY_DISPATCH].reduce((out, [from, to]) => out.split(from).join(to), html);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'" };

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#?\w+);/g, (m, e: string) => ENTITIES[e] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}

export interface Section {
  /** Heading text, null for the lead before the first h2. */
  title: string | null;
  id: string | null;
  html: string;
}

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Splits at h2 and gives every h2 an anchor id. Joining `html` of all sections gives the page back. */
export function splitSections(html: string): Section[] {
  const parts = html.split(/(?=<h2[ >])/);
  const used = new Set<string>();
  return parts
    .filter((p) => p.trim() !== "")
    .map((p) => {
      const m = /^<h2[^>]*>([\s\S]*?)<\/h2>/.exec(p);
      if (!m) return { title: null, id: null, html: p };
      const title = text(m[1] ?? "");
      let id = slugify(title) || "sekce";
      for (let n = 2; used.has(id); n++) id = `${slugify(title)}-${n}`;
      used.add(id);
      return { title, id, html: p.replace(/^<h2[^>]*>/, `<h2 id="${id}">`) };
    });
}

/** Contact page: list items that only repeat the contact card (e-mail, phone) are removed, the rest carries new information. */
export function dropContactDuplicates(html: string): string {
  return html.replace(/<li>\s*<strong>\s*(?:E-mail|Telefon):?\s*<\/strong>[\s\S]*?<\/li>\s*/g, "");
}
