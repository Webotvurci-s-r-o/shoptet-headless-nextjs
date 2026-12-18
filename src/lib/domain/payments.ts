/** Display rank of a payment method: card/online first, transfer next, cash on delivery or in person last. */
function rank(m: { code: string; name: string }): number {
  if (m.code === "cashOnDelivery" || /hotov|dobírk|dobirk|cash|osobn/i.test(m.name)) return 3;
  if (m.code === "paymentCard" || /kart|online|card|apple|google/i.test(m.name)) return 0;
  if (m.code === "transfer") return 1;
  return 2;
}

/** Stable sort for the cart page: online payments lead, cash goes to the end. */
export function sortPayments<T extends { code: string; name: string }>(methods: readonly T[]): T[] {
  return methods.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map(({ m }) => m);
}
