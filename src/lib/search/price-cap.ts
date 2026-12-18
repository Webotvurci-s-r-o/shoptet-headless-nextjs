/**
 * Price ceiling in a search query ("do 500", "under €20"): parsing and conversion between the shop currencies.
 * Pure (no server-only), the language switch uses it in the browser too.
 */
import { CZK_PER_EUR } from "@/config/currency";

const PRICE_NUMBER = String.raw`(\d{1,3}(?:[  ]\d{3})+|\d+)(?:[.,](\d{1,2}))?`;
const PRICE_CAP = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:do|pod|max\.?|maximalne|maximálně|under|below|up\s+to|less\s+than|max)\s*([€$])?\s*${PRICE_NUMBER}(?:\s*(kč|kc|czk|,-|€|eur|euro|euros))?(?![\p{L}\p{N}])`,
  "iu",
);

export interface FoundPriceCap {
  max: number;
  rest: string;
  /** Position of the matched phrase in the query. */
  start: number;
  end: number;
}

/** Finds the price ceiling in a query; `max` is in the currency of `lang` (CZK for cs, EUR for en). */
export function findPriceCap(query: string, lang = "cs"): FoundPriceCap | undefined {
  const m = PRICE_CAP.exec(query);
  if (!m) return undefined;
  let max = Number(`${m[2]!.replace(/[  ]/g, "")}${m[3] ? `.${m[3]}` : ""}`);
  const unit = (m[4] ?? (m[1] === "€" ? "€" : "")).toLowerCase();
  const stated = /^(€|eur|euro|euros)$/.test(unit) ? "EUR" : unit ? "CZK" : undefined;
  const page = lang === "en" ? "EUR" : "CZK";
  if (stated && stated !== page) max = stated === "EUR" ? max * CZK_PER_EUR : Math.ceil(max / CZK_PER_EUR);
  const end = m.index + m[0].length;
  const rest = `${query.slice(0, m.index)} ${query.slice(end)}`.replace(/\s+/g, " ").trim();
  return { max, rest, start: m.index, end };
}

/** Price ceiling of a query ("do 500 Kč", "under €20", "below 20") in the currency of `lang`, and the rest of the query. */
export function parsePriceCap(query: string, lang = "cs"): { max: number; rest: string } | undefined {
  const found = findPriceCap(query, lang);
  return found ? { max: found.max, rest: found.rest } : undefined;
}

/** Ceiling converted to the other shop currency: whole euros (at least 1), Kč rounded to tens (at least 10). */
export function convertCap(max: number, to: "cs" | "en"): number {
  return to === "en" ? Math.max(1, Math.round(max / CZK_PER_EUR)) : Math.max(10, Math.round((max * CZK_PER_EUR) / 10) * 10);
}

/** Rewrites the price ceiling of a query for the other language ("do 500" -> "under 20"); other queries pass through. */
export function convertQueryCap(query: string, from: "cs" | "en", to: "cs" | "en"): string {
  if (from === to) return query;
  const cap = findPriceCap(query, from);
  if (!cap) return query;
  const phrase = `${to === "en" ? "under" : "do"} ${convertCap(cap.max, to)}`;
  return `${query.slice(0, cap.start)}${phrase}${query.slice(cap.end)}`;
}
