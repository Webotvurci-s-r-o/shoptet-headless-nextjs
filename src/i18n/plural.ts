export type PluralCategory = "one" | "few" | "many" | "other";

const rules: Record<string, Intl.PluralRules> = {};

/** CLDR plural category of an integer for the locale (cs: one/few/many/other, en: one/other). */
export function pluralCategory(locale: string, n: number): PluralCategory {
  rules[locale] ??= new Intl.PluralRules(locale);
  const c = rules[locale].select(n);
  return c === "one" || c === "few" || c === "many" ? c : "other";
}

/**
 * Picks a form by plural category; `many` and `few` fall back to `other` when missing.
 * Czech: one 1, few 2-4, other 5+ (CLDR `many` is for fractions only), so `other` carries "5+".
 */
export function plural<T = string>(locale: string, n: number, forms: { one: T; few?: T; many?: T; other: T }): T {
  const c = pluralCategory(locale, n);
  return forms[c] ?? forms.other;
}
