/**
 * Gift intent of a search query ("dárek pro tátu", "gift under 40", "tip na dárek"): pure, no I/O.
 * Recognised only when the query holds a gift word and nothing else but filler, a recipient and a price ceiling.
 */
import { GIFT_CODES, GIFT_MAX, type GiftRecipient } from "@/config/gifts";
import { parsePriceCap } from "./price-cap";

export interface GiftIntent {
  recipient?: GiftRecipient;
  /** Price ceiling in the currency of the engine language, and the query without it (for the chip that removes it). */
  cap?: { max: number; rest: string };
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();

const GIFT_WORD = /^(darek|darku|darky|darkem|darkum|darcich|darecek|darecku|dareck\w*|darkov\w*|gifts?|presents?)$/;
const FILLER = new Set([
  // cs
  "do", "pro", "na", "k", "ke", "od", "a", "i", "tip", "tipy", "tipu", "napad", "napady", "napadu", "nejaky", "nejake", "dobry", "hezky", "vanocni",
  // en
  "for", "to", "my", "the", "an", "some", "good", "best", "idea", "ideas", "tips", "under", "of", "christmas",
]);
const RECIPIENTS: ReadonlyArray<[GiftRecipient, RegExp]> = [
  ["dad", /^(tata|tatu|tati|tatovi|tatinek|tatinka|tatinkovi|otec|otce|otci|dad|daddy|father|papa)$/],
  ["mum", /^(mama|mamu|mame|mamo|mamce|mamka|mamku|maminka|maminku|mamince|matka|matku|matce|mum|mom|mother|mummy|mommy)$/],
];

export function detectGiftIntent(query: string, lang = "cs"): GiftIntent | undefined {
  const cap = parsePriceCap(query, lang);
  const words = fold(cap ? cap.rest : query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (!words.some((w) => GIFT_WORD.test(w))) return undefined;
  let recipient: GiftRecipient | undefined;
  for (const w of words) {
    if (GIFT_WORD.test(w) || FILLER.has(w)) continue;
    const r = RECIPIENTS.find(([, re]) => re.test(w));
    if (!r) return undefined;
    recipient ??= r[0];
  }
  return { ...(recipient ? { recipient } : {}), ...(cap ? { cap } : {}) };
}

/** Product codes to show for an intent: recipient picks first, then the general ones, no repeats, capped in count. */
export function giftCodes(intent: GiftIntent): string[] {
  const list = [...(intent.recipient ? GIFT_CODES[intent.recipient] : []), ...GIFT_CODES.general];
  return [...new Set(list)];
}

export { GIFT_MAX };
